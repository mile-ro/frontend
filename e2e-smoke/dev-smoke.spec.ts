import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test, type Page, type Request, type TestInfo } from "@playwright/test";

/**
 * 개발 서버 대상 읽기 전용 스모크 (목업 E2E 와 별개)
 *   DEV_SMOKE_URL=https://<개발 서버>/c/<mapId> npm run e2e:dev-smoke
 *
 * 읽기 전용 보장
 * - 열어 보는 주소는 친구 시점 /c/<mapId> 하나. 「편지 쓰기」를 누르지 않아요
 * - 브라우저에서 나가는 GET · HEAD · OPTIONS 외의 요청은 전부 서버로 보내지 않고 막아요(page.route). 하나라도 같은 출처 /api 로 가려 하면 실패
 *
 * 결과 상태: PASS · FAIL · NOT TESTED · INFO. 증거는 e2e-smoke-results/ (report.md · report.json · 실패한 항목의 스크린샷 · 콘솔 · 네트워크)
 */

const TARGET = process.env.DEV_SMOKE_URL ?? "";
const OUT = "e2e-smoke-results";
/** 섬에 세우는 요정 수 상한. src/entities/christmas-map/island-shape.ts 의 MAX_ELVES 와 같아야 해요(바뀌면 여기도) */
const MAX_ELVES = 48;
const CYCLES = Number(process.env.DEV_SMOKE_CYCLES ?? 4);
const HEAP_GROWTH_LIMIT = Number(process.env.DEV_SMOKE_HEAP_GROWTH ?? 0.5); // 첫 입장 대비 마지막 입장 힙 증가 허용치(휴리스틱)

type Status = "PASS" | "FAIL" | "NOT TESTED" | "INFO";
type Row = { item: string; status: Status; detail: string };
// 항목은 메모리가 아니라 파일에 바로 이어 써요. 테스트가 실패하면 Playwright 가 워커를 새로 띄워서 메모리에 모은 결과가 사라지기 때문이에요
const ROWS_FILE = `${OUT}/rows.jsonl`;
let failsInTest = 0; // 이 테스트에서 record 로 남긴 FAIL 수. 0 인데 테스트가 실패했으면 예외로 죽은 거라 afterEach 에서 FAIL 행을 따로 남겨요
const add = (item: string, status: Status, detail = "") => {
  mkdirSync(OUT, { recursive: true });
  appendFileSync(ROWS_FILE, JSON.stringify({ item, status, detail }) + "\n");
};
const record = (item: string, status: Status, detail = "") => {
  add(item, status, detail);
  if (status === "FAIL") {
    failsInTest++;
    expect.soft(false, `${item}: ${detail}`).toBe(true);
  }
};

/** 이 스모크가 확인하지 못하는 것. 항상 리포트에 남겨요 */
const ALWAYS_NOT_TESTED: Row[] = [
  { item: "얼굴 텍스처의 실제 픽셀 내용", status: "NOT TESTED", detail: "WebGL 에 올라간 캔버스 업로드 횟수로만 간접 확인해요(맞는 얼굴인지는 못 봐요)" },
  { item: "얼굴 주소 만료(404) 뒤 섬 재요청 · 실패한 얼굴만 다시 받기", status: "NOT TESTED", detail: "서버 데이터를 깨뜨려야 해서 읽기 전용에서는 못 해요. 목업 E2E / 수동 확인 필요" },
  { item: "요정에게 다가가기(focus) · 뒤로 돌아오기", status: "NOT TESTED", detail: "요정 위치를 화면 좌표로 구할 수 없어요" },
  { item: "앱 안 이동(SPA) 뒤 재입장 누수", status: "NOT TESTED", detail: "전체 새로고침 방식의 이탈·재입장만 측정해요" },
  { item: "WebKit · 인앱 브라우저", status: "NOT TESTED", detail: "Chromium(Pixel 7 뷰포트)만 써요" },
  { item: "편지 쓰기 · 봉인 · 삭제 흐름", status: "NOT TESTED", detail: "서버 데이터를 만들게 되어 금지" },
];

type NetEntry = { at: number; method: string; url: string; type: string; status?: number; failure?: string };
type LogEntry = { at: number; type: string; text: string; url?: string };
type GlStats = { uploads: number; canvasUploads: number; contexts: number; lost: number };

function watch(page: Page, origin: string) {
  const t0 = Date.now();
  const net: NetEntry[] = [];
  const logs: LogEntry[] = [];
  const pageErrors: string[] = [];
  const blocked: string[] = [];
  const faceUrls = new Set<string>(); // 실제로 요정이 서는 pin(최근 MAX_ELVES 명)의 얼굴만. 앱은 이 요정들 것만 불러와요
  const stats = { pins: 0, faceAll: 0 }; // 응답 pin 수 · 오래돼서 안 서는 pin 까지 합친 얼굴 수(설명용)
  const byReq = new Map<Request, NetEntry>();

  void page.route("**/*", (route) => {
    const req = route.request();
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method())) {
      blocked.push(`${req.method()} ${req.url()}`);
      return route.abort();
    }
    return route.continue();
  });
  page.on("request", (r) => {
    const n: NetEntry = { at: Date.now() - t0, method: r.method(), url: r.url(), type: r.resourceType() };
    byReq.set(r, n);
    net.push(n);
  });
  page.on("requestfailed", (r) => {
    const n = byReq.get(r);
    if (n) n.failure = r.failure()?.errorText ?? "failed";
  });
  page.on("response", (r) => {
    const n = byReq.get(r.request());
    if (n) n.status = r.status();
    if (!r.url().includes("/api/") || r.request().method() !== "GET" || !(r.headers()["content-type"] ?? "").includes("json")) return;
    void r.json().then((j: unknown) => {
      const root = j as { pins?: unknown; data?: { pins?: unknown } } | null;
      const pins = Array.isArray(root?.pins) ? root.pins : Array.isArray(root?.data?.pins) ? root.data.pins : [];
      const list = pins as { characterFaceUrl?: string | null }[];
      stats.pins = list.length;
      stats.faceAll = list.filter((p) => p?.characterFaceUrl).length;
      // 방문자 화면은 최근 MAX_ELVES 명만 세워요(elfPins). 오래된 pin 의 얼굴은 요청되지 않는 게 정상이에요
      list.slice(Math.max(0, list.length - MAX_ELVES)).forEach((p) => { if (p?.characterFaceUrl) faceUrls.add(p.characterFaceUrl); });
    }, () => {});
  });
  page.on("console", (m) => logs.push({ at: Date.now() - t0, type: m.type(), text: m.text(), url: m.location().url }));
  page.on("pageerror", (e) => pageErrors.push(String(e.stack ?? e)));

  const facePath = (u: string) => {
    const x = new URL(u, origin);
    return x.origin + x.pathname;
  };
  const faceRequests = () => {
    const paths = new Set([...faceUrls].map(facePath));
    return net.filter((n) => n.method === "GET" && !n.url.includes("/api/") && paths.has(facePath(n.url)));
  };
  return { net, logs, pageErrors, blocked, faceUrls, stats, faceRequests, facePath, origin };
}
type Watch = ReturnType<typeof watch>;

async function installGlHooks(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __gl: GlStats };
    w.__gl = { uploads: 0, canvasUploads: 0, contexts: 0, lost: 0 };
    const isCanvasLike = (x: unknown) => x instanceof HTMLCanvasElement || (typeof ImageBitmap !== "undefined" && x instanceof ImageBitmap);
    for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
      for (const name of ["texImage2D", "texImage3D", "texSubImage2D"] as const) {
        const proto = C.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
        const orig = proto[name];
        if (!orig) continue;
        proto[name] = function (this: unknown, ...a: unknown[]) {
          w.__gl.uploads++;
          if (a.some(isCanvasLike)) w.__gl.canvasUploads++;
          return orig.apply(this, a);
        };
      }
    }
    const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, t: string, ...r: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, ...r: unknown[]) {
      if (/webgl/.test(t)) w.__gl.contexts++;
      return getContext.call(this, t, ...r);
    } as typeof HTMLCanvasElement.prototype.getContext;
    document.addEventListener("webglcontextlost", () => { w.__gl.lost++; }, true);
  });
}
const gl = (page: Page) => page.evaluate(() => (window as unknown as { __gl: GlStats }).__gl);

/** 버튼 등이 나타나거나(visible) 사라질(hidden) 때까지 최대 ms 기다려요. 소프트웨어 WebGL 은 느려서 고정 대기 대신 상태를 기다려요 */
const reached = (loc: ReturnType<Page["locator"]>, state: "visible" | "hidden", ms = 10_000) =>
  loc.waitFor({ state, timeout: ms }).then(() => true, () => false);

/** 응답도 실패도 아직 없는 요청(진행 중) */
const pending = (n: NetEntry) => n.status === undefined && !n.failure;

/** 지도 진입 + 얼굴 요청이 끝날 때까지 기다려요(요청 수가 3초 동안 안 변하고, 진행 중인 얼굴 요청이 없으면 끝. 최대 30초) */
async function openMap(page: Page, w: Watch) {
  await page.goto(TARGET, { waitUntil: "domcontentloaded" });
  await page.locator("canvas:visible").first().waitFor({ state: "visible", timeout: 30_000 });
  let last = -1, stable = 0;
  for (let i = 0; i < 60 && stable < 6; i++) {
    await page.waitForTimeout(500);
    const n = w.faceRequests().length + w.net.length;
    stable = n === last && !w.faceRequests().some(pending) ? stable + 1 : 0;
    last = n;
  }
}

/** 응답 상태 ≥400 · 요청 실패. 얼굴 없는 처음 방문자의 /api/me 401(NO_SESSION)은 정상이라 따로 빼요 */
function failures(w: Watch) {
  const bad = w.net.filter((n) => n.failure || (n.status ?? 0) >= 400);
  const expected = bad.filter((n) => n.method === "GET" && new URL(n.url).pathname === "/api/me" && n.status === 401);
  const aborted = (n: NetEntry) => /ERR_ABORTED/.test(n.failure ?? "");
  return { expected, real: bad.filter((n) => !expected.includes(n) && !aborted(n)), aborted: bad.filter(aborted) };
}

const dump = (testInfo: TestInfo, w: Watch) => {
  const dir = `${OUT}/${testInfo.title.replace(/[^\w가-힣-]+/g, "_")}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/console.json`, JSON.stringify({ logs: w.logs, pageErrors: w.pageErrors }, null, 2));
  writeFileSync(`${dir}/network.json`, JSON.stringify({ blockedNonGet: w.blocked, requests: w.net }, null, 2));
  return dir;
};

test.beforeAll(() => {
  if (!TARGET) throw new Error("DEV_SMOKE_URL 이 비었어요. 예: DEV_SMOKE_URL=https://<개발 서버>/c/<mapId> npm run e2e:dev-smoke");
  const u = new URL(TARGET);
  if (!/^\/c\/[^/]+\/?$/.test(u.pathname)) throw new Error(`DEV_SMOKE_URL 은 친구 시점 /c/<mapId> 여야 해요(쓰기 화면 /write 는 안 돼요): ${u.pathname}`);
});

let current: { w: Watch; page: Page } | undefined;
test.beforeEach(() => { failsInTest = 0; });
test.afterEach(async ({}, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) {
    // 이동 · 캔버스 대기 · 클릭 · CDP 같은 곳에서 예외로 죽으면 record(FAIL) 이 없어요. 리포트에 실패가 빠지지 않게 여기서 남겨요
    if (failsInTest === 0) add(`테스트 실패: ${testInfo.title}`, "FAIL", (testInfo.error?.message ?? testInfo.status ?? "").split("\n")[0].slice(0, 300));
    if (current) {
      const dir = dump(testInfo, current.w);
      await current.page.screenshot({ path: `${dir}/screenshot.png` }).catch(() => {});
      add(`증거 저장 (${testInfo.title})`, "INFO", dir);
    }
  }
  current = undefined;
});

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  const saved = (() => { try { return readFileSync(ROWS_FILE, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Row); } catch { return []; } })();
  const all = [...saved, ...ALWAYS_NOT_TESTED];
  writeFileSync(`${OUT}/report.json`, JSON.stringify({ target: TARGET.replace(/\/c\/[^/]+/, "/c/<mapId>"), rows: all }, null, 2));
  const md = ["# Dev Smoke 결과", "", "| 항목 | 상태 | 내용 |", "|---|---|---|", ...all.map((r) => `| ${r.item} | ${r.status} | ${r.detail.replace(/\|/g, "\\|").replace(/\n/g, " ")} |`)].join("\n");
  writeFileSync(`${OUT}/report.md`, md + "\n");
  console.log("\n" + md + "\n");
});

test("1 최초 진입: 얼굴 렌더링 · 콘솔 · 네트워크 · 얼굴 요청 중복", async ({ page }) => {
  const w = watch(page, new URL(TARGET).origin);
  current = { w, page };
  await installGlHooks(page);
  await openMap(page, w);

  record("지도 캔버스 표시", (await page.locator("canvas:visible").first().isVisible()) ? "PASS" : "FAIL");

  const faces = w.faceUrls.size;
  const reqs = w.faceRequests();
  const bad = reqs.filter((n) => n.failure || pending(n) || (n.status ?? 0) >= 400); // 응답이 아직 없는 요청도 성공으로 세지 않아요
  const stillPending = reqs.filter(pending).length;
  // 섬에 서는 요정의 얼굴 파일마다 성공(2xx~3xx)한 요청이 하나는 있어야 해요. 일부만 불러오고 멈추는 회귀를 잡아요
  const okPaths = new Set(reqs.filter((n) => !n.failure && n.status !== undefined && n.status < 400).map((n) => w.facePath(n.url)));
  const missing = [...new Set([...w.faceUrls].map(w.facePath))].filter((u) => !okPaths.has(u));
  const g = await gl(page);
  if (faces === 0) {
    const why = w.stats.faceAll === 0
      ? "섬 응답에 characterFaceUrl 이 하나도 없어요"
      : `얼굴이 있는 편지 ${w.stats.faceAll}통이 모두 오래돼서(전체 ${w.stats.pins}통 중 최근 ${MAX_ELVES}명만 섬에 서요) 요청 대상이 아니에요`;
    record("얼굴 텍스처 렌더링", "NOT TESTED", `${why}(얼굴이 있는 요정이 서는 마일섬 주소로 다시 돌려야 해요)`);
    record("얼굴 이미지 요청", "NOT TESTED", why);
  } else {
    record("얼굴 이미지 요청 성공", missing.length === 0 && bad.length === 0 ? "PASS" : "FAIL", `섬에 서는 요정의 얼굴 ${new Set([...w.faceUrls].map(w.facePath)).size}개(응답 전체 ${w.stats.faceAll}개) · 요청 ${reqs.length}번 · 실패 ${bad.length}번 (그중 응답 없음 ${stillPending}번) · 못 받은 얼굴 ${missing.length}개${missing.length ? ": " + missing.slice(0, 3).map((u) => new URL(u).pathname).join(", ") : ""}`);
    record("얼굴 텍스처 렌더링(간접)", g.canvasUploads > 0 ? "PASS" : "FAIL", `WebGL 캔버스 업로드 ${g.canvasUploads}회 / 전체 업로드 ${g.uploads}회 (요정 몸 텍스처도 섞여요)`);
    const byUrl = new Map<string, number>();
    for (const n of reqs) byUrl.set(n.url, (byUrl.get(n.url) ?? 0) + 1);
    const dup = [...byUrl].filter(([, c]) => c > 1);
    record("얼굴 이미지 중복 요청", dup.length === 0 ? "PASS" : "FAIL", `고유 주소 ${byUrl.size}개 · 같은 주소 2번 이상 ${dup.length}건${dup.length ? ": " + dup.map(([u, c]) => `${new URL(u).pathname}×${c}`).join(", ") : ""}`);
  }

  const errs = w.logs.filter((l) => l.type === "error" && !(l.url && failures(w).expected.some((n) => n.url === l.url)));
  const glAll = w.logs.filter((l) => /webgl|gl_|invalid_(operation|enum|value)/i.test(l.text) && (l.type === "warning" || l.type === "error"));
  // 「GL Driver Message (… Performance …)」는 헤드리스 소프트웨어 렌더러가 내는 성능 안내라 앱 오류로 세지 않아요
  const glPerf = glAll.filter((l) => /GL Driver Message.*Performance/i.test(l.text));
  const glWarn = glAll.filter((l) => !glPerf.includes(l));
  if (glPerf.length) record("GPU 성능 안내(소프트웨어 렌더러)", "INFO", `${glPerf.length}건: ${glPerf[0].text.slice(0, 120)}`);
  record("JavaScript 오류(pageerror)", w.pageErrors.length === 0 ? "PASS" : "FAIL", w.pageErrors[0]?.split("\n")[0] ?? "");
  record("콘솔 error", errs.length === 0 ? "PASS" : "FAIL", errs.slice(0, 3).map((l) => l.text.slice(0, 160)).join(" / "));
  record("WebGL 경고·오류", glWarn.length === 0 && g.lost === 0 ? "PASS" : "FAIL", `경고 ${glWarn.length}건 · 컨텍스트 손실 ${g.lost}회 ${glWarn[0]?.text.slice(0, 160) ?? ""}`);

  const f = failures(w);
  record("네트워크 요청 실패(≥400 · 실패)", f.real.length === 0 ? "PASS" : "FAIL", f.real.slice(0, 5).map((n) => `${n.method} ${new URL(n.url).pathname} → ${n.status ?? n.failure}`).join(" / "));
  if (f.expected.length) record("처음 방문자 /api/me 401", "INFO", `${f.expected.length}번(NO_SESSION 은 정상)`);
  if (f.aborted.length) record("취소된 요청(ERR_ABORTED)", "INFO", `${f.aborted.length}건 (페이지 전환 · 효과 정리 때 생겨요)`);

  const sameOriginMutations = w.blocked.filter((b) => b.includes(w.origin));
  record("읽기 전용 보장(같은 출처 GET 외 요청 시도)", sameOriginMutations.length === 0 ? "PASS" : "FAIL", `막은 GET 외 요청 ${w.blocked.length}건(분석 비콘 등 포함) · 같은 출처 ${sameOriginMutations.length}건`);
  expect(w.blocked.filter((b) => b.includes(w.origin) && b.includes("/api/"))).toEqual([]);
});

test("2 확대 · 축소 · 이동", async ({ page }) => {
  const w = watch(page, new URL(TARGET).origin);
  current = { w, page };
  await installGlHooks(page);
  await openMap(page, w);

  const box = await page.locator("canvas:visible").first().boundingBox();
  if (!box) return record("확대·축소·이동", "NOT TESTED", "캔버스 위치를 못 구했어요");
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const before = { errors: w.logs.filter((l) => l.type === "error").length + w.pageErrors.length, faces: w.faceRequests().length };
  const recenter = page.getByRole("button", { name: /섬 전체 보기/ });

  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -900); // 확대
  record("확대 → 「섬 전체 보기」 버튼 표시", (await reached(recenter, "visible")) ? "PASS" : "FAIL", "확대하면 홈 위치에서 벗어나 버튼이 떠야 해요(최대 10초 기다림)");
  await page.mouse.wheel(0, 1800); // 축소
  await page.waitForTimeout(800);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 90, cy + 40, { steps: 12 });
  await page.mouse.up();
  if (await reached(recenter, "visible", 5_000)) {
    await recenter.click();
    record("「섬 전체 보기」 복귀", (await reached(recenter, "hidden")) ? "PASS" : "FAIL", "눌러서 홈으로 돌아오면 버튼이 사라져야 해요(최대 10초 기다림)");
  } else {
    record("「섬 전체 보기」 복귀", "NOT TESTED", "이동·축소 뒤 버튼이 안 떠서 복귀를 못 눌렀어요");
  }

  const g = await gl(page);
  const after = { errors: w.logs.filter((l) => l.type === "error").length + w.pageErrors.length, faces: w.faceRequests().length };
  record("조작 중 새 오류", after.errors === before.errors ? "PASS" : "FAIL", `오류 ${before.errors} → ${after.errors}`);
  record("조작 중 얼굴 재요청", after.faces === before.faces ? "PASS" : "FAIL", `얼굴 요청 ${before.faces} → ${after.faces}`);
  record("조작 중 WebGL 컨텍스트 손실", g.lost === 0 ? "PASS" : "FAIL", `${g.lost}회`);
  record("조작 뒤 캔버스 유지", (await page.locator("canvas:visible").first().isVisible()) ? "PASS" : "FAIL");
});

test("3 이탈 · 재입장 누수 징후", async ({ page, context }) => {
  const w = watch(page, new URL(TARGET).origin);
  current = { w, page };
  await installGlHooks(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  const metrics = async () => {
    await cdp.send("HeapProfiler.enable").catch(() => {});
    await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
    const { metrics: m } = await cdp.send("Performance.getMetrics");
    const get = (k: string) => m.find((x) => x.name === k)?.value ?? 0;
    return { heap: get("JSHeapUsedSize"), nodes: get("Nodes"), listeners: get("JSEventListeners") };
  };

  const samples: { heap: number; nodes: number; listeners: number; faceReqs: number; faceUrls: string }[] = [];
  for (let i = 0; i < CYCLES; i++) {
    const reqBefore = w.faceRequests().length;
    await openMap(page, w);
    const s = await metrics();
    samples.push({ ...s, faceReqs: w.faceRequests().length - reqBefore, faceUrls: [...w.faceUrls].sort().join("|") });
    await page.goto("about:blank");
  }
  const mb = (n: number) => (n / 1048576).toFixed(1) + "MB";
  const first = samples[0], last = samples[samples.length - 1];
  record("재입장 반복 측정", "INFO", samples.map((s, i) => `#${i + 1} 힙 ${mb(s.heap)} · 노드 ${s.nodes} · 리스너 ${s.listeners} · 얼굴 요청 ${s.faceReqs}`).join(" / "));
  // 각 입장은 새 문서라 첫 입장보다 한참 커지면 앱이 아니라 브라우저 쪽 누수일 수 있어요. 휴리스틱이에요
  const growth = (last.heap - first.heap) / first.heap;
  record("힙 증가(첫 입장 대비 마지막)", growth <= HEAP_GROWTH_LIMIT ? "PASS" : "FAIL", `${(growth * 100).toFixed(0)}% (허용 ${HEAP_GROWTH_LIMIT * 100}%)`);
  const nodeGrowth = (last.nodes - first.nodes) / Math.max(first.nodes, 1);
  record("DOM 노드 증가", nodeGrowth <= 0.2 ? "PASS" : "FAIL", `${(nodeGrowth * 100).toFixed(0)}%`);
  if (w.faceUrls.size) {
    const perEntry = samples.map((s) => s.faceReqs);
    record("재입장 때 얼굴 요청 수", Math.max(...perEntry) <= perEntry[0] ? "PASS" : "FAIL", `입장별 ${perEntry.join(", ")}번 (브라우저 캐시 덕에 줄어드는 건 정상)`);
    const changed = new Set(samples.map((s) => s.faceUrls)).size > 1;
    record("서버가 요청마다 새 얼굴 주소를 주는가", "INFO", changed ? "예: 같은 얼굴도 입장마다 주소(? 뒤)가 달라요 → 주소 전체가 아니라 파일(? 앞)로 비교하는 수정이 필요한 상황이에요" : "아니오: 입장마다 같은 주소예요");
  } else {
    record("재입장 얼굴 요청", "NOT TESTED", "얼굴 주소 없음");
  }
});
