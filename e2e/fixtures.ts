import { expect, test as base, type Page } from "@playwright/test";

/**
 * 목업은 브라우저 안에서 응답해서(shared/api/mock) page.route 로는 /api 요청이 안 보여요.
 * 그래서 목업이 쓰는 `new URL(path, "http://mock.local")` 를 가로채 호출을 기록하고, 원하면 실패시켜요.
 *   await calls(page, /\/api\/letters\/\d+\/open/)        → 지금까지 불린 횟수
 *   await failNext(page, /\/api\/milemaps\//, 1)           → 다음 1번을 NETWORK_ERROR 로
 * 주의: 메서드는 못 구해서 경로로만 구분해요. 새로고침(page.goto/reload)하면 기록 · 목업 상태가 다 초기화돼요.
 */
type Hooks = {
  __calls: string[];
  __fail: { re: string; n: number }[];
  __brokenImages: number;
  __photoPins: boolean;
  mockLoseSession: () => void;
};

/** 이 파일의 init script. 문자열로 직렬화되니 바깥 변수를 쓰면 안 돼요 */
function installHooks() {
  const w = window as unknown as Hooks & { URL: typeof URL };
  w.__calls = [];
  w.__fail = [];
  w.__brokenImages = 0;
  w.__photoPins = false;
  // A8 편지 도착 팝업은 모든 화면 위에 떠서 다른 테스트를 막아요. 기본은 「다 봤음」으로 두고, showArrivals(page) 로 지워요
  try {
    const key = "milero.arrival.3f2a8c1e-7b4d-4e9a-9c1b-2d5e6f7a8b9c";
    if (localStorage.getItem(key) === null) localStorage.setItem(key, String(Number.MAX_SAFE_INTEGER)); // 앱이 남긴 표시는 그대로 둬요
  } catch {
    // 저장소가 없는 페이지(about:blank)
  }
  w.URL = new Proxy(URL, {
    construct(target, args: [string | URL, (string | URL)?], newTarget) {
      if (args[1] === "http://mock.local") {
        const path = String(args[0]);
        w.__calls.push(path);
        const rule = w.__fail.find((r) => r.n > 0 && new RegExp(r.re).test(path));
        if (rule) {
          rule.n--;
          throw new TypeError("e2e: injected network failure");
        }
      }
      return Reflect.construct(target, args, newTarget);
    },
  });
  // 사진 스티커 핀 · 만료된 주소 흉내. 목업에는 PHOTO 핀이 없어서(스티커 업로드는 누끼 모델이 필요) 응답을 고쳐서 만들어요
  const text = Response.prototype.text;
  Response.prototype.text = async function (this: Response) {
    let body = await text.call(this);
    if (w.__photoPins && body.includes('"pins"')) {
      const json = JSON.parse(body);
      for (const p of json.pins) {
        p.envelopeDesign = "PHOTO";
        p.envelopeImageUrl = "https://photos.e2e.test/sticker.svg?v=ok"; // RemoteImage 는 http(s) 주소만 만료로 봐요. 응답은 page.route 가 만들어요
      }
      body = JSON.stringify(json);
    }
    if (w.__brokenImages > 0 && body.includes("photos.e2e.test")) {
      w.__brokenImages--; // 사진 주소가 든 응답 n 번만 깨뜨려요(주소의 v=ok → v=broken). 그다음 응답은 정상(= 새 주소)
      body = body.replace(/photos\.e2e\.test\/sticker\.svg\?v=ok/g, "photos.e2e.test/sticker.svg?v=broken");
    }
    return body;
  };
}

// 지도 타일은 외부(OpenFreeMap) 대신 빈 타일로. 타일 서버 장애/오프라인에 테스트가 흔들리지 않고 핀(오버레이)은 그대로 떠요.
// vector_layers 에 스타일이 쓰는 레이어(water · boundary)가 없으면 MapLibre 가 에러를 내서 MapCanvas 가 「지도를 불러오지 못했어요」로 바뀌어요
const tileJson = (origin: string) => JSON.stringify({ tilejson: "3.0.0", tiles: [`${origin}/e2e-tiles/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14, vector_layers: [{ id: "water", fields: {} }, { id: "boundary", fields: {} }] });

export const test = base.extend({
  page: async ({ page }, run) => {
    await page.addInitScript(installHooks);
    await page.route("https://tiles.openfreemap.org/**", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: tileJson("https://tiles.openfreemap.org") }));
    // 가짜 사진 서버: v=ok 는 그림, 그 밖(v=broken)은 만료된 주소처럼 403
    await page.route("https://photos.e2e.test/**", (route) =>
      new URL(route.request().url()).searchParams.get("v") === "ok"
        ? route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#c00"/></svg>' })
        : route.fulfill({ status: 403, body: "expired" }));
    await page.route("**/e2e-tiles/**", (route) => route.fulfill({ status: 200, contentType: "application/x-protobuf", headers: { "access-control-allow-origin": "*" }, body: "" }));
    // dev 서버는 느려서 hydration 전에 누르면 클릭이 사라져요. goto 뒤에 main 안의 요소가 전부 hydrate 될 때까지 기다려요
    const goto = page.goto.bind(page);
    page.goto = async (to, options) => {
      const response = await goto(to, options);
      await page
        .waitForFunction(() => {
          const main = document.querySelector("main");
          const hydrated = (el: Element) => Object.keys(el).some((k) => k.startsWith("__reactProps$"));
          const controls = [...document.querySelectorAll("main :is(button, a[href], input, textarea)")].filter((e) => !e.matches('[class*="maplibregl"]'));
          return !!main && Object.keys(main).some((k) => k.startsWith("__reactFiber$")) && controls.every(hydrated);
        }, undefined, { timeout: 30_000 })
        .catch(() => undefined);
      // 목업의 http://mock.local 이 바뀌면 기록이 늘 비어서 calls(...) toBe(0) 검사가 헛통과해요. 화면이 뜬 뒤에도 호출이 하나도 없으면 바로 알려요
      await page
        .waitForFunction(() => (window as unknown as Hooks).__calls.length > 0, undefined, { timeout: 10_000 })
        .catch(() => { throw new Error("목업 호출 기록이 비었어요. src/shared/api/mock/index.ts 의 mock.local 이 바뀌었는지 확인하세요"); });
      return response;
    };
    await run(page);
  },
});
export { expect };

export const calls = (page: Page, re: RegExp) =>
  page.evaluate((src) => (window as unknown as Hooks).__calls.filter((p) => new RegExp(src).test(p)).length, re.source);

export const failNext = (page: Page, re: RegExp, n = 1) =>
  page.evaluate(([src, count]) => { (window as unknown as Hooks).__fail.push({ re: src as string, n: count as number }); }, [re.source, n]);

/** 마일맵 응답의 핀을 전부 사진 스티커(PHOTO)로 바꿔요 */
export const photoPins = (page: Page) => page.addInitScript(() => { (window as unknown as Hooks).__photoPins = true; });

/** 사진 주소가 든 다음 응답 n 개의 그림 주소를 깨뜨려요(만료 흉내). 그 뒤 응답은 정상 주소. goto 전에 불러도 돼요 */
export const breakImages = (page: Page, n = 1e9) => page.addInitScript((count) => { (window as unknown as Hooks).__brokenImages = count; }, n);

/**
 * A8 「이미 본 편지」 표시를 정해요. mark 가 없으면 「안 봄」(지금 편지가 모두 새 편지). goto 전에 불러요.
 * 첫 페이지에서 한 번만 정해서, 그 뒤 다시 들어올 때는 앱이 남긴 표시를 그대로 봐요
 */
export const showArrivals = (page: Page, mark?: string) => page.addInitScript((at) => {
  if (location.origin === "null" || sessionStorage.getItem("e2e.arrivals")) return;
  sessionStorage.setItem("e2e.arrivals", "1");
  localStorage.setItem("milero.arrival.3f2a8c1e-7b4d-4e9a-9c1b-2d5e6f7a8b9c", at ? String(Date.parse(at)) : "");
}, mark ?? "");

/** 쿠키 소실 (목업 콘솔 함수) */
export const loseSession = (page: Page) => page.evaluate(() => (window as unknown as Hooks).mockLoseSession());

