// #198 준비: 주인 화면(/map)을 열어 둔 채 0시(opensAt)를 넘겨, /map/open 으로 넘어갈 때 받는 요청을 기록한다.
// 임시 서버 전용. 시험 마일섬의 opens_at 을 몇십 초 뒤로 맞춘 다음 실행한다.
//   node record-open-transition.mjs https://lt.internal <session> <opensAtEpochMs> > transition.json
import { chromium, devices } from "@playwright/test";

const [base, session, opensAtMs] = process.argv.slice(2);
if (base !== "https://lt.internal") throw new Error("BASE 는 https://lt.internal 만 허용");
const origin = new URL(base).origin;

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "ko-KR", timezoneId: "Asia/Seoul", ignoreHTTPSErrors: true });
await ctx.addCookies([{ name: "session", value: session, domain: "lt.internal", path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]);
// 프론트는 오픈 시각을 코드의 12/25 0시로 보고, 시각은 응답 Date 헤더(serverNow)로 맞춘다.
// 그래서 응답 Date 를 "DB 의 opens_at 이 12/25 0시가 되도록" 옮겨 준다. 백엔드 판정은 DB opens_at 과 실제 시각을 쓴다.
const SHIFT = Date.parse("2026-12-25T00:00:00+09:00") - Number(opensAtMs);
// 다른 origin 으로는 나가지 않는다(이미지 서명 URL 등은 건너뛰고 기록만)
const skipped = new Set();
await ctx.route("**/*", async (r) => {
  if (new URL(r.request().url()).origin !== origin) { skipped.add(new URL(r.request().url()).origin); return r.abort(); }
  const res = await r.fetch({ maxRedirects: 0 });
  return r.fulfill({ response: res, headers: { ...res.headers(), date: new Date(Date.now() + SHIFT).toUTCString() } });
});
const page = await ctx.newPage();
const log = [];
const pending = [];
page.on("response", (res) => pending.push((async () => {
  const req = res.request();
  const u = new URL(res.url());
  if (u.origin !== origin) return;
  const body = await res.body().catch(() => Buffer.alloc(0));
  log.push({ at: Date.now(), method: req.method(), path: u.pathname + u.search, status: res.status(), bytes: body.length, rsc: !!req.headers()["rsc"], ...(req.headers()["rsc"] ? { headers: Object.fromEntries(Object.entries(req.headers()).filter(([k]) => k !== "cookie")) } : {}), type: res.headers()["content-type"] ?? "" });
})()));

await page.goto(`${base}/map`, { waitUntil: "networkidle" });
const loadedAt = Date.now();
// 0시 지나 /map/open 으로 넘어갈 때까지 (최대 2분)
await page.waitForURL(/\/map\/open/, { timeout: 120_000 }).catch(async (e) => {
  await page.screenshot({ path: "transition-fail.png" });
  console.error(JSON.stringify(log.slice(-20)));
  throw e;
});
const switchedAt = Date.now();
await page.waitForLoadState("networkidle");
await page.waitForTimeout(8000);
await Promise.allSettled(pending);
await page.screenshot({ path: "transition.png" });
const open = Number(opensAtMs);
// opensAt 1초 전부터 = 0시 재조회 + 전환에서 받은 것
const after = log.filter((x) => x.at >= Math.min(open - 1000, switchedAt)).map((x) => ({ ...x, t: x.at - open }));
console.log(JSON.stringify({ loadedAt: loadedAt - open, switchedAt: switchedAt - open, url: page.url(), skipped: [...skipped], before: log.length - after.length, requests: after }, null, 1));
await browser.close();
