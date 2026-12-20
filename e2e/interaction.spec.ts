import type { Page } from "@playwright/test";
import { calls, expect, failNext, test } from "./fixtures";
import { closingMilo, openLetters, openObjectStep, readToLast, startWriting } from "./flows";
import { FRIEND_MAP_ID, url } from "./servers";

test.use({ baseURL: url("default") });

// 1x1 PNG. 사진 올리기 · 스티커 테스트의 입력 파일
const PNG = { name: "a.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") };
const save = (page: Page) => page.locator("[data-status][role=status]");

test("15. 시트 접근성: 포커스 이동 · 배경 inert · 닫힘 뒤 포커스 복귀 · 300ms 더블탭 보호", async ({ page }) => {
  await page.goto("/map");
  const trigger = page.getByRole("button", { name: "내 마일섬 메뉴" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog", { name: "내 마일섬 메뉴" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toBeFocused();
  // 배경은 inert, 시트 자신은 아니에요. Tab 을 눌러도 배경 버튼으로 못 나가요
  expect(await page.evaluate(() => document.querySelectorAll("[inert]").length)).toBeGreaterThan(0);
  expect(await sheet.evaluate((el) => el.closest("[inert]") !== null)).toBe(false);
  await expect(trigger).not.toBeFocused();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !document.activeElement?.closest("[inert]"))).toBe(true);
  expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest("[role=dialog]"))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.querySelectorAll("[inert]").length)).toBe(0);

  // 더블탭: 연 직후(300ms 안) 딤 클릭은 무시, 그 뒤에는 닫혀요. 한 번의 evaluate 안에서 눌러야 지연에 안 흔들려요
  await page.evaluate(() => new Promise<void>((done) => {
    (document.querySelector('[aria-label="내 마일섬 메뉴"]') as HTMLElement).click();
    setTimeout(() => { (document.querySelector("[role=dialog]")!.previousElementSibling as HTMLElement).click(); done(); }, 50);
  }));
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(400);
  await page.evaluate(() => (document.querySelector('[role=dialog]')!.previousElementSibling as HTMLElement).click());
  await expect(sheet).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("16. 저장 상태: 저장 중… → 저장됨, 실패 → 저장하지 못했어요 [다시 시도] → 재시도 성공", async ({ page }) => {
  const body = await startWriting(page);
  // 짧게 지나가는 「저장 중…」을 놓치지 않게 상태 문구 변화를 기록해요
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { __saveSeen: string[] }).__saveSeen = []);
    new MutationObserver(() => {
      const t = document.querySelector("[data-status][role=status]")?.textContent?.trim() ?? "";
      if (t && seen[seen.length - 1] !== t) seen.push(t);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await body.fill("저장 상태를 봐요");
  await expect(save(page)).toHaveText("저장됨");
  const seen = await page.evaluate(() => (window as unknown as { __saveSeen: string[] }).__saveSeen);
  expect(seen).toEqual(["저장 중…", "저장됨"]);

  await failNext(page, /\/api\/letters\/\d+$/, 1);
  await body.fill("저장이 한 번 실패해요");
  await expect(save(page)).toContainText("저장하지 못했어요");
  const patches = await calls(page, /\/api\/letters\/\d+$/);
  await save(page).getByRole("button", { name: "다시 시도" }).click();
  await expect(save(page)).toHaveText("저장됨");
  expect(await calls(page, /\/api\/letters\/\d+$/)).toBe(patches + 1);
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeHidden();
});

test.describe("17. 사진 업로드 403", () => {
  const upload = /\/api\/letters\/\d+\/photo\/upload-url/;
  const attach = async (page: Page, fails: number) => {
    await startWriting(page);
    await page.evaluate((n) => { (globalThis as { __mockUploadFail?: number }).__mockUploadFail = n; }, fails);
    await page.locator("input[type=file]").setInputFiles(PNG);
  };

  test("첫 PUT 403 → 새 업로드 주소로 1회 재시도해 붙어요", async ({ page }) => {
    await attach(page, 1);
    await expect(page.getByRole("button", { name: "사진 빼기" })).toBeVisible();
    expect(await calls(page, upload)).toBe(2); // 주소를 다시 받았어요
  });

  test("두 번 연속 403 → 「사진을 붙이지 못했어요」, 더 재시도하지 않아요", async ({ page }) => {
    await attach(page, 2);
    await expect(page.getByRole("status").filter({ hasText: "사진을 붙이지 못했어요. 다시 골라 주세요" })).toBeVisible();
    await expect(page.getByRole("button", { name: "사진 빼기" })).toBeHidden();
    await page.waitForTimeout(800);
    expect(await calls(page, upload)).toBe(2);
  });

  test("업로드 주소를 못 받으면(네트워크) → 「인터넷 연결을 확인해 주세요」", async ({ page }) => {
    await startWriting(page);
    await failNext(page, upload, 2);
    await page.locator("input[type=file]").setInputFiles(PNG);
    await expect(page.getByRole("status").filter({ hasText: "인터넷 연결을 확인해 주세요" })).toBeVisible();
  });
});

test("18-0. 「내 사진으로 만들기」 → 얼굴 맞추기 → 마일로 얼굴 (#110 시험)", async ({ page }) => {
  await openObjectStep(page);
  await page.locator("label input[type=file]").setInputFiles(PNG);
  await expect(page.getByRole("heading", { name: /얼굴을 타원에/ })).toBeVisible();
  await page.getByRole("button", { name: "이 얼굴로 할게요" }).click();
  await expect(page.getByRole("button", { name: "원래 얼굴" })).toBeVisible();
  await page.getByRole("button", { name: "원래 얼굴" }).click();
  await expect(page.getByLabel("내 사진으로 만들기")).toBeAttached();
});

// #110 시험: 「내 사진으로 만들기」가 얼굴 넣기로 바뀌어 사진 스티커(누끼) 흐름은 입구가 없어요. 얼굴을 채택하지 않으면 skip 을 되돌려요
test.describe.skip("18. 누끼 지연 · 실패", () => {
  /** 오브제 단계에서 「사진」 고르고 주인공 누르기. 누끼 엔진(jsdelivr wasm)을 route 로 조절해요 */
  const pickPhoto = async (page: Page, expectMaking = true) => {
    await openObjectStep(page);
    await page.locator("label input[type=file]").setInputFiles(PNG);
    // 엔진 받기가 바로 실패하면 누르기 화면이 눈에 띄기 전에 지나가요
    if (!expectMaking) return;
    await expect(page.getByRole("heading", { name: "편지로 보일 사진을 선택하세요" })).toBeVisible();
    await page.getByRole("button", { name: "사진에서 스티커로 만들 곳 누르기" }).click(); // 사진을 읽는 중에도 누를 수 있어요
    await expect(page.getByRole("heading", { name: "배경을 지우고 있어요" })).toBeVisible();
  };

  test("사진을 누르지 않아도 로딩 8초 뒤 기본 스티커를 고를 수 있고 30초에 돌아와요", async ({ page }) => {
    await page.route("**/cdn.jsdelivr.net/**", () => {});
    await page.clock.install();
    await pickPhoto(page, false);
    await expect(page.getByText("사진을 살펴보는 중이에요. 먼저 눌러도 돼요")).toBeVisible();
    await page.clock.fastForward(9_000);
    await expect(page.getByRole("button", { name: "기본 스티커로 할게요" })).toBeVisible();
    await page.clock.fastForward(30_000);
    await expect(page.getByText("너무 오래 걸려요. 다른 사진을 고르거나 기본 스티커를 써 주세요")).toBeVisible();
    await expect(page.getByLabel("내 사진으로 만들기")).toBeAttached();
  });

  test("Enter로 중앙을 누르고 작은 후보를 걸러낸 뒤 실제 면적이 가장 큰 후보를 선택해요", async ({ page }) => {
    await openObjectStep(page);
    // 사진 분석 워커만 대신해 후보 순서가 면적 순서와 다른 경우를 재현해요.
    await page.evaluate(() => {
      const sizes = new WeakMap<Worker, number>();
      Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
        apply(send, worker: Worker, args) {
          const [data] = args;
          const size = sizes.get(worker);
          if (data?.pixels instanceof Uint8ClampedArray) {
            sizes.set(worker, data.width * data.height);
            worker.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
          } else if (size && data.x === 0.5 && data.y === 0.5) {
            const masks = [0.01, 0.75, 0.3].map(cover => new Float32Array(size).fill(1, 0, size * cover));
            worker.dispatchEvent(new MessageEvent("message", { data: { kind: "masks", masks } }));
          } else {
            return Reflect.apply(send, worker, args);
          }
        },
      });
    });
    await page.getByLabel("내 사진으로 만들기").setInputFiles("docs/experiments/sticker-sam/photos/03_apple.jpg");
    const target = page.getByRole("button", { name: "사진에서 스티커로 만들 곳 누르기" });
    await target.press("Enter");
    const choices = page.getByRole("button", { name: /^후보 / });
    await expect(choices).toHaveCount(2);
    await expect(choices.first()).toHaveAttribute("aria-pressed", "true");
    await choices.last().click();
    await expect(choices.last()).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "다른 곳 누르기" }).click();
    await target.press("Enter");
    await expect(choices.first()).toHaveAttribute("aria-pressed", "true");
  });

  test("투명 PNG는 모델을 받지 않고 바로 스티커로 저장해요", async ({ page }) => {
    const models: string[] = [];
    await page.route("**/models/mobile-sam/**", route => {
      models.push(route.request().url());
      return route.abort();
    });
    await openObjectStep(page);
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 100;
      canvas.getContext("2d")!.fillRect(20, 20, 60, 60);
      return canvas.toDataURL().split(",")[1];
    });
    await page.getByLabel("내 사진으로 만들기").setInputFiles({ ...PNG, buffer: Buffer.from(png, "base64") });
    await expect(page.getByAltText("내 사진 스티커")).toBeVisible();
    await expect(page.getByRole("button", { name: "다른 곳 누르기" })).toBeHidden();
    await page.getByRole("button", { name: "이 스티커에 담기" }).click();
    await expect(page.getByRole("heading", { name: "스티커 완성" })).toBeHidden();
    expect(models).toEqual([]);
  });

  test("엔진을 못 받으면(지연) 8초 뒤 「기본 스티커로」, 30초에 시간 제한 토스트 (가짜 시계)", async ({ page }) => {
    await page.route("**/cdn.jsdelivr.net/**", () => {}); // 응답 안 줌 = 영영 받는 중
    await page.clock.install();
    await page.clock.resume();
    await pickPhoto(page);
    const useDefault = page.getByRole("button", { name: "기본 스티커로 할게요" });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
    await page.clock.runFor(3_000);
    await expect(useDefault).toBeHidden();
    await expect(page.getByText("보통 2~3초면 끝나요")).toBeVisible();
    await page.clock.runFor(6_000); // 합쳐서 8초 넘음
    await expect(useDefault).toBeVisible();
    await expect(page.getByText("오래 걸리면 기본 스티커로 해도 괜찮아요")).toBeVisible();
    await expect(page.getByRole("heading", { name: "배경을 지우고 있어요" })).toBeVisible(); // 9초 쯤엔 아직 만드는 중
    await page.clock.fastForward(30_000); // 토스트 타이머까지 돌지 않게 runFor 대신 fastForward
    await expect(page.getByText("너무 오래 걸려요. 다른 사진을 고르거나 기본 스티커를 써 주세요")).toBeVisible();
    await expect(page.getByRole("heading", { name: "배경을 지우고 있어요" })).toBeHidden(); // A03 으로 돌아왔어요
  });

  test("엔진 받기 실패 → 「인터넷 연결을 확인하고 다시 골라 주세요」", async ({ page }) => {
    await page.route("**/cdn.jsdelivr.net/**", (r) => r.abort());
    await pickPhoto(page, false);
    await expect(page.getByText("인터넷 연결을 확인하고 다시 골라 주세요")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "배경을 지우고 있어요" })).toBeHidden();
  });

  test("「기본 스티커로 할게요」 → 오브제 단계로 돌아가요", async ({ page }) => {
    await page.route("**/cdn.jsdelivr.net/**", () => {});
    await page.clock.install();
    await page.clock.resume();
    await pickPhoto(page);
    await page.clock.fastForward(9_000);
    await page.getByRole("button", { name: "기본 스티커로 할게요" }).click();
    await expect(page.getByRole("heading", { name: "배경을 지우고 있어요" })).toBeHidden();
    await expect(page.getByRole("button", { name: "마일로 요정에게 보내기" })).toBeVisible();
  });
});

test("22. GA 비활성: gtag 요청 0건 · 콘솔 에러 0 · gtag 없음", async ({ page }) => {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => /googletagmanager|google-analytics/.test(r.url()) && external.push(r.url()));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/map");
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click(); // track() 이 불리는 동작
  await page.getByRole("alertdialog").getByRole("button", { name: "편지 쓰기" }).click(); // 내 마일섬이 있어서 먼저 묻는 모달
  await expect(page).toHaveURL(/\/write$/);
  await page.waitForTimeout(1_000);
  expect(external).toEqual([]);
  expect(await page.evaluate(() => typeof (window as unknown as { gtag?: unknown }).gtag)).toBe("undefined");
  expect(await page.evaluate(() => document.querySelectorAll('script[src*="googletagmanager"]').length)).toBe(0);
  expect(errors).toEqual([]);
});

test.describe("19. reduced-motion", () => {
  test.use({ baseURL: url("afterOpen") });

  test("눈 · 편지 나타나기 · 마일로 말풍선 모션이 설정을 따라요 @motion", async ({ page }) => {
    const total = await openLetters(page);
    const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
    const popup = page.getByRole("dialog", { name: "받은 편지" });
    // 효과가 바깥 상자에 있든 안쪽 편지지에 있든 찾아요(#167 에서 편지지로 옮겨요)
    const seconds = await popup.evaluate((el) => Math.max(...[el, ...el.querySelectorAll('[class*="scroll"]')].map((n) => parseFloat(getComputedStyle(n).animationDuration))));
    expect(seconds < 0.1).toBe(reduced); // 260ms 로 떠오르는 연출

    await page.keyboard.press("Escape");
    const flake = page.locator('[class*="flake"]').first();
    await expect(flake).toBeAttached();
    expect(await flake.evaluate((el) => getComputedStyle(el).animationName === "none")).toBe(reduced); // 눈 떨어지기

    await page.getByRole("button", { name: "편지 열기" }).click();
    await readToLast(page, total);
    await page.getByRole("button", { name: "다 읽었어요" }).click();
    const typing = closingMilo(page).getByRole("button", { name: "글자 모두 보기" });
    if (reduced) { // 한 글자씩 나오지 않고 바로 다 보여요
      await expect(closingMilo(page)).toContainText("마일섬에 찾아와 주세요.");
      await expect(typing).toHaveCount(0);
    } else {
      await expect(typing).toBeAttached();
    }
  });
});

test.describe("20. 에러 경계", () => {
  test.use({ baseURL: url("afterOpen") });
  const FLAG = "milero:chunk-reloaded";
  /** C05 가 렌더하면서 편지 목록을 고를 때(pins.flatMap) 던지게 해서 라우트 렌더 에러를 만들어요. __boom=false 면 정상 */
  const boom = (page: Page, message: string) => page.addInitScript((m) => {
    const w = window as unknown as { __boom: string | false };
    w.__boom = m;
    const orig = Array.prototype.flatMap;
    Array.prototype.flatMap = function (this: unknown[], ...a: Parameters<typeof orig>) {
      const first = this[0];
      if (w.__boom && first && typeof first === "object" && "letterId" in first) throw new Error(w.__boom); // 편지 목록일 때만
      return orig.apply(this, a);
    } as typeof orig;
  }, message);
  const docs = (page: Page) => {
    const seen = { n: 0 };
    page.on("request", (r) => r.resourceType() === "document" && r.url().endsWith("/map/open") && seen.n++);
    return seen;
  };

  test("렌더 에러 → 스타일된 에러 화면, 「다시 시도」로 복구", async ({ page }) => {
    await boom(page, "boom");
    await page.goto("/map/open");
    await expect(page.getByRole("heading", { name: "문제가 생겼어요" })).toBeVisible();
    await expect(page.getByText("계속되면 앱을 닫고 다시 열어 보세요")).toBeVisible();
    await page.evaluate(() => { (window as unknown as { __boom: false }).__boom = false; });
    await page.getByRole("button", { name: "다시 시도" }).click();
    await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible();
  });

  test("청크 로드 실패 → 한 번 새로 불러오고, 10초 안에 또 실패하면 반복하지 않아요", async ({ page }) => {
    await boom(page, "Loading chunk 9 failed. (ChunkLoadError)");
    const seen = docs(page);
    await page.goto("/map/open");
    await expect.poll(() => seen.n, { timeout: 30_000 }).toBe(2); // 1회 새로 불러옴
    await expect(page.getByRole("heading", { name: "문제가 생겼어요" })).toBeVisible();
    expect(await page.evaluate((k) => Number(sessionStorage.getItem(k)) > 0, FLAG)).toBe(true);
    await page.waitForTimeout(3_000);
    expect(seen.n).toBe(2); // 무한 반복 없음
  });

  test("10초 지난 뒤의 청크 실패는 다시 새로 불러와요", async ({ page }) => {
    await boom(page, "Loading chunk 9 failed. (ChunkLoadError)");
    const seen = docs(page);
    await page.goto("/map/open");
    await expect.poll(() => seen.n, { timeout: 30_000 }).toBe(2); // 1회차 reload 까지. 안 기다리면 새로 불러오는 중에 아래 evaluate 가 끊겨요
    await page.waitForLoadState();
    await expect(page.getByRole("heading", { name: "문제가 생겼어요" })).toBeVisible({ timeout: 30_000 });
    await page.evaluate((k) => sessionStorage.setItem(k, String(Date.now() - 11_000)), FLAG); // 10초 넘게 지난 걸로
    await page.getByRole("button", { name: "다시 시도" }).click(); // 다시 렌더 → 같은 에러 → 가드가 풀려 있어서 reload
    await expect.poll(() => seen.n, { timeout: 30_000 }).toBe(3);
  });

  test("저장소가 막힌 인앱: 청크 실패여도 새로 불러오지 않아요", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, "sessionStorage", { get() { throw new DOMException("denied", "SecurityError"); } }));
    await boom(page, "Loading chunk 9 failed. (ChunkLoadError)");
    const seen = docs(page);
    await page.goto("/map/open");
    await expect(page.getByRole("heading", { name: "문제가 생겼어요" })).toBeVisible();
    await page.waitForTimeout(2_000);
    expect(seen.n).toBe(1);
  });

  test("없는 mapId → not-found 화면, 「내 마일섬 만들기」 · 「관리 링크로 열기」", async ({ page }) => {
    await page.goto("/c/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("heading", { name: "찾을 수 없는 페이지예요" })).toBeVisible();
    await page.getByRole("button", { name: "관리 링크로 열기" }).click();
    await expect(page).toHaveURL(/\/map$/);
    await page.goto("/c/00000000-0000-4000-8000-000000000000");
    await page.getByRole("button", { name: "내 마일섬 만들기" }).click();
    await expect(page).not.toHaveURL(/\/c\//);
  });

  test("404 「이전으로」: 링크로 바로 들어왔으면 사이트 밖이 아니라 첫 화면으로", async ({ page }) => {
    await page.goto("/c/00000000-0000-4000-8000-000000000000");
    await page.getByRole("button", { name: "이전으로" }).click();
    await expect(page).not.toHaveURL(/\/c\//); // 첫 화면(/)으로 가요. 이 서버는 내 마일맵이 있어 /map 으로 이어져요
  });
});

test.describe("21. 오프라인 · 타임아웃", () => {
  test("/map 을 못 불러오면 영구 로딩이 아니라 에러 화면 + 「다시 불러오기」, 복구되면 지도 (네트워크 실패 주입)", async ({ page }) => {
    // 목업은 브라우저 안에서 응답해서 context.setOffline 이 API 에 닿지 않아요. 같은 NETWORK_ERROR 를 failNext 훅으로 만들어요
    await page.addInitScript(() => { (window as unknown as { __fail: { re: string; n: number }[] }).__fail.push({ re: "/api/(me|milemaps)", n: 99 }); });
    await page.goto("/map");
    await expect(page.getByRole("heading", { name: /마일섬을\s*불러오지 못했어요/ })).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => { (window as unknown as { __fail: unknown[] }).__fail.length = 0; });
    await page.getByRole("button", { name: "다시 불러오기" }).click();
    await expect(page.getByRole("heading", { name: /마일섬을\s*불러오지 못했어요/ })).toBeHidden();
    await expect(page.getByRole("button", { name: "내 마일섬 메뉴" })).toBeVisible();
  });

  test.skip("15초 타임아웃 → TIMEOUT 문구", () => {
    // 목업 모드의 request() 는 mockFetch 를 deadline 과 겨루지 않고 그대로 await 해서(shared/api/http.ts) 15초 제한이 걸리지 않아요.
    // 필요한 변경: 목업 지연을 주입하는 훅(__mockDelay)과 mockFetch 를 d.signal 과 race. 실서버/real fetch 모드에서만 확인 가능.
  });
});
