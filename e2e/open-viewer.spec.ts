import { calls, expect, failNext, test } from "./fixtures";
import { closingMilo, expectRead, openLetters, passClosingMilo, readCount, readToLast } from "./flows";
import { OWNER_MAP_ID, url } from "./servers";

test.use({ baseURL: url("afterOpen") });

const OPEN = /\/api\/letters\/\d+\/open/;
const MAP = new RegExp(`/api/milemaps/${OWNER_MAP_ID}$`);

test("12a. → 키를 누른 채여도 한 통만 넘어가고, Esc 로 닫혀요 @webkit", async ({ page }) => {
  const total = await openLetters(page);
  await expect.poll(() => calls(page, OPEN)).toBe(1);
  await expect(page.getByRole("button", { name: "다음 편지" })).toBeEnabled(); // 편지가 열려야 넘길 수 있어요

  // 누르고 있는 동안 repeat 이벤트. 하나씩 보내면 그 사이 다음 편지가 열려 버려서(느린 엔진) 한꺼번에 보내요
  await page.evaluate(() => {
    for (let i = 0; i < 5; i++) window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", repeat: i > 0 }));
  });
  await expectRead(page, total, 2);
  await expect.poll(() => calls(page, OPEN)).toBe(2); // 중간 편지는 열지 않았어요
  await page.waitForTimeout(500);
  await expectRead(page, total, 2);
  expect(await calls(page, OPEN)).toBe(2);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible(); // C05
});

test("12d. 「‹ ›」로 넘기고, 이전으로 가도 읽은 수는 줄지 않아요", async ({ page }) => {
  const total = await openLetters(page);
  const prev = page.getByRole("button", { name: "이전 편지" });
  const next = page.getByRole("button", { name: "다음 편지" });
  await expect(prev).toHaveCount(0); // 첫 편지에는 「›」만

  await next.click();
  await expectRead(page, total, 2);
  await prev.click();
  await expect(prev).toHaveCount(0); // 첫 편지로 돌아왔어요
  await expectRead(page, total, 2);
  await next.click();
  await expect(prev).toBeVisible();
  await expectRead(page, total, 2); // 이미 읽은 편지라 그대로
  await next.click();
  await expectRead(page, total, 3);
});

test("12b. 마지막 편지에서 넘기면 마일로의 인사가 나오고, 지도를 한 번만 다시 받아요", async ({ page }) => {
  const total = await openLetters(page);
  await readToLast(page, total);

  const before = await calls(page, MAP);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight"); // 물러나는 중에 또 눌러도 무시
  await page.keyboard.press("ArrowLeft"); // 이전으로도 안 가요
  await expect(readCount(page)).toHaveCount(0);
  await expect(closingMilo(page)).toContainText("도착한 편지를 다 읽었어요!");
  expect(await calls(page, MAP) - before).toBe(1);

  await passClosingMilo(page);
  await expect(closingMilo(page)).toContainText("메리 크리스마스!");
  await closingMilo(page).getByRole("button", { name: "내 마일섬으로" }).click();
  await expect(page).toHaveURL(/\/map$/);
});

test("12c. 다 읽은 뒤 지도를 다시 받지 못해도 마일로의 인사로 넘어가요", async ({ page }) => {
  const total = await openLetters(page);
  await readToLast(page, total);
  const before = await calls(page, MAP);
  await failNext(page, MAP, 2); // 쿼리 기본 재시도 1회까지 실패시켜요
  await page.getByRole("button", { name: "다 읽었어요" }).click();
  await expect(closingMilo(page)).toContainText("도착한 편지를 다 읽었어요!");
  await expect.poll(() => calls(page, MAP)).toBe(before + 2); // 두 번 다 실패한 뒤에도
  await passClosingMilo(page); // 끝까지 볼 수 있어요
});

test("12f. 한 통이 계속 안 열려도 다음 편지로 넘어갈 수 있어요", async ({ page }) => {
  const total = await openLetters(page);
  const next = page.getByRole("button", { name: "다음 편지" });
  await expect(next).toBeEnabled();
  await failNext(page, OPEN, 2); // 둘째 편지: 처음 열기 · 「다시 열기」 모두 실패
  await next.click();
  await page.getByRole("button", { name: "다시 열기" }).click();
  await expect.poll(() => calls(page, OPEN)).toBe(3);
  await expect(page.getByText("편지를 열지 못했어요")).toBeVisible();
  await next.click();
  await expectRead(page, total, 3);
  await expect.poll(() => calls(page, OPEN)).toBe(4);
  await expect(page.getByText("편지를 열지 못했어요")).toBeHidden(); // 셋째 편지는 열렸어요
});

test("12g. 못 연 편지가 남으면 끝까지 넘겨도 마무리하지 않고 C05 로 돌아가요. 다시 열면 마무리로 가요", async ({ page }) => {
  const total = await openLetters(page);
  const next = page.getByRole("button", { name: "다음 편지" });
  await expect(next).toBeEnabled();
  await failNext(page, OPEN, 1); // 둘째 편지만 한 번 실패
  await next.click();
  await expect(page.getByText("편지를 열지 못했어요")).toBeVisible();
  await readToLast(page, total, 2);
  await page.getByRole("button", { name: "다 읽었어요" }).click();
  await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible();
  await expect(closingMilo(page)).toBeHidden();

  await page.getByRole("button", { name: "편지 열기" }).click();
  await expectRead(page, total, 1);
  await readToLast(page, total);
  await page.getByRole("button", { name: "다 읽었어요" }).click();
  await expect(closingMilo(page)).toContainText("도착한 편지를 다 읽었어요!");
});

test("13c. 개봉 편지는 4분 안에는 다시 열지 않고, 지나면 다시 받아요 (가짜 시계)", async ({ page }) => {
  await page.clock.install();
  await page.clock.resume(); // 시계는 흐르되 fastForward 로 건너뛸 수 있게
  await openLetters(page);
  await expect.poll(() => calls(page, OPEN)).toBe(1);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "편지 열기" }).click();
  await expect(readCount(page)).toBeVisible();
  await page.waitForTimeout(600);
  expect(await calls(page, OPEN)).toBe(1); // 신선해서 그대로 써요

  await page.keyboard.press("Escape");
  await page.clock.fastForward("04:30");
  await page.getByRole("button", { name: "편지 열기" }).click();
  await expect.poll(() => calls(page, OPEN)).toBe(2); // 사진 주소 5분 만료 전에 새 주소
});

test("12e. 개봉 뒤 관리 링크를 새로 받으면 「12월 25일」 대신 개봉 뒤 문구가 떠요", async ({ page }) => {
  const total = await openLetters(page);
  await readToLast(page, total);
  await page.getByRole("button", { name: "다 읽었어요" }).click();
  await passClosingMilo(page);
  await closingMilo(page).getByRole("button", { name: "관리 링크 새로 받기" }).click();
  await page.getByRole("button", { name: "새로 받기", exact: true }).click();
  await expect(page.getByRole("heading", { name: /새 관리 링크로\s*언제든 열어요/ })).toBeVisible();
  await expect(page.getByText("12월 25일에 열어요")).toBeHidden();
});

test("12h. 「편지 열기」를 누르면 LOADING 이 먼저 보이고, 섬이 그려진 뒤에 걷히며 편지가 나와요 @webkit", async ({ page }) => {
  await page.goto("/map/open");
  const open = page.getByRole("button", { name: "편지 열기" });
  await expect(open).toBeVisible();
  // 섬을 만드는 동안 화면이 멈춰서, 순서를 페이지 안에서 적어 둬요
  await page.evaluate(() => {
    const w = window as unknown as { __order: string[] };
    w.__order = [];
    const seen = (name: string) => { if (!w.__order.includes(name)) w.__order.push(name); };
    const look = () => {
      const text = [...document.querySelectorAll("p")].find((p) => p.textContent === "LOADING");
      if (text && getComputedStyle(text.parentElement!).opacity === "1") seen("loading");
      if (document.querySelector("canvas[data-engine]")) seen("island");
      if (document.querySelector("[role=dialog]")) seen("letter");
    };
    new MutationObserver(look).observe(document.body, { childList: true, subtree: true });
  });
  await open.click();
  await expect(page.getByText("From. 커비")).toBeVisible();
  await expect(page.getByText("LOADING")).toBeHidden();
  const order = await page.evaluate(() => (window as unknown as { __order: string[] }).__order);
  expect(order[0]).toBe("loading");
  expect(order.at(-1)).toBe("letter");
});

test("12i. LOADING 중에 뒤로 가면 C05 로 돌아가고, 다시 열 수 있어요", async ({ page }) => {
  await page.goto("/map/open");
  const open = page.getByRole("button", { name: "편지 열기" });
  await expect(open).toBeVisible();
  // 섬을 만드느라 멈추기 전에 돌아가야 해서, 누르고 바로 다음 프레임에 페이지 안에서 뒤로 가요
  expect(await page.evaluate(() => new Promise((resolve) => {
    [...document.querySelectorAll("button")].find((b) => b.textContent === "편지 열기")!.click();
    requestAnimationFrame(() => {
      const loading = [...document.querySelectorAll("p")].some((p) => p.textContent === "LOADING");
      history.back();
      resolve(loading);
    });
  }))).toBe(true);
  await expect(open).toBeVisible();
  await expect(page.getByText("LOADING")).toHaveCount(0);
  expect(await calls(page, OPEN)).toBe(0); // 편지는 아직 열지 않았어요
  await open.click();
  await expect(page.getByText("From. 커비")).toBeVisible();
});
