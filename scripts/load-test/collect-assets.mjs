// F1 시험 직전에 실행: 실제 브라우저(캐시 없음)가 /c/[mapId]를 열 때 받는 파일 목록을 assets.json 으로 저장한다.
// 배포하면 파일 이름이 바뀌니 시험 직전에 다시 돌린다.
//   node scripts/load-test/collect-assets.mjs https://dev.hanmadi.link <mapId>
import { writeFileSync } from "node:fs";
import { chromium, devices } from "@playwright/test";

const [base, mapId] = process.argv.slice(2);
if (!base || !mapId) throw new Error("usage: collect-assets.mjs <BASE> <mapId>");
// 임시 시험 서버 이름은 ALLOWED_BASE 로 넘긴다. 운영 도메인은 넘겨도 거부한다
if (/milero\.kr/i.test(base + "," + (process.env.ALLOWED_BASE ?? ""))) throw new Error("운영 도메인에는 쓰지 않아요");
const ALLOWED = ["https://dev.hanmadi.link", "http://localhost:3000", ...(process.env.ALLOWED_BASE ?? "").split(",").filter(Boolean)];
if (!ALLOWED.includes(base.replace(/\/+$/, ""))) throw new Error(`허용되지 않은 BASE: ${base} (허용: ${ALLOWED.join(", ")})`);
const origin = new URL(base).origin;

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "ko-KR", timezoneId: "Asia/Seoul" });
// 같은 origin 만 허용: 리다이렉트로 다른 곳(운영 포함)에 나가지 않게 막는다
// 같은 origin 이 아니면 막는다. route.continue() 는 리다이렉트를 그대로 따라가서 다른 origin(운영 포함)으로 나가므로(로컬 가짜 서버로 확인),
// 모든 요청을 route.fetch({ maxRedirects: 0 }) 로 직접 받아 3xx 면 따라가지 않고 중단한다.
// 압축 후 전송량은 이 방식으로 재지 못하니 k6 의 data_received 로 본다.
const blocked = []; // 치명적: 다른 origin 으로의 페이지 이동 · 리다이렉트
const skipped = new Set(); // 건너뜀: 다른 origin 의 이미지 등 하위 요청(예: 캐릭터 얼굴 서명 URL). 우리 서버 부하와 무관해서 시험 목록에서 뺀다
await ctx.route("**/*", async (r) => {
  const req = r.request();
  if (new URL(req.url()).origin !== origin) {
    if (req.isNavigationRequest()) blocked.push(req.url());
    else skipped.add(new URL(req.url()).origin);
    return r.abort();
  }
  const res = await r.fetch({ maxRedirects: 0 });
  if (res.status() >= 300 && res.status() < 400) { blocked.push(`${res.status()} ${req.url()} → ${res.headers()["location"]}`); return r.abort(); }
  return r.fulfill({ response: res });
});
const page = await ctx.newPage();
const pending = [];
const seen = new Map(); // url -> { bytes, type, at }
const t0 = Date.now();
page.on("response", (res) => { pending.push((async () => {
  const u = new URL(res.url());
  if (u.origin !== new URL(base).origin || u.pathname.startsWith("/api/")) return;
  const body = await res.body().catch(() => Buffer.alloc(0));
  seen.set(u.pathname + u.search, {
    bytes: body.length, // 압축을 푼 크기
    type: res.headers()["content-type"] ?? "",
    at: Date.now() - t0,
  });
  })()); });
await page.goto(`${base}/c/${mapId}`, { waitUntil: "networkidle" });
await page.waitForTimeout(8000); // 3D · 배경 음악은 화면이 뜬 뒤에 받는다
await Promise.allSettled(pending); // 응답 본문 읽기가 모두 끝난 뒤에 저장
if (blocked.length) throw new Error(`다른 origin 으로 이동/리다이렉트가 차단됨: ${[...new Set(blocked)].join(", ")}`);
if (skipped.size) console.warn(`다른 origin 하위 요청은 건너뜀(목록에서 제외): ${[...skipped].join(", ")}`);
if (new URL(page.url()).origin !== origin) throw new Error(`리다이렉트됨: ${page.url()}`);
const list = [...seen].map(([path, v]) => ({ path, ...v }));
const kind = (p) => (/\.js(\?|$)/.test(p) ? "js" : /\.css/.test(p) ? "css" : /\.woff2?/.test(p) ? "font" : /\.(mp3|m4a|ogg|wav)/.test(p) ? "music" : /^\/c\//.test(p) ? "html" : "other");
const out = list.map((x) => ({ ...x, kind: kind(x.path) }));
writeFileSync(new URL("./assets.json", import.meta.url), JSON.stringify({ base, mapId, assets: out }, null, 1));
const sum = {};
for (const x of out) {
  sum[x.kind] ??= { n: 0, bytes: 0 };
  sum[x.kind].n++;
  sum[x.kind].bytes += x.bytes;
}
console.table(sum);
await browser.close();
