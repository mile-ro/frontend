import { calls, expect, failNext, test } from "./fixtures";
import { OWNER_MAP_ID, url } from "./servers";

test.use({ baseURL: url("afterOpen") });

const OPEN = /\/api\/letters\/\d+\/open/;
const MAP = new RegExp(`/api/milemaps/${OWNER_MAP_ID}$`);

async function openViewer(page: import("@playwright/test").Page) {
  await page.goto("/map/open");
  await page.getByRole("button", { name: "편지 열기" }).click();
  const progress = page.getByRole("progressbar", { name: "읽은 편지" });
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  return Number(await progress.getAttribute("aria-valuemax")); // 받은 편지 수(목업 데이터가 바뀌어도 맞게)
}

test("12a. → 키를 누른 채여도 한 통만 넘어가고, Esc 로 닫혀요 @webkit", async ({ page }) => {
  await openViewer(page);
  await expect(page.getByText("스와이프로 넘겨보세요")).toBeVisible();
  const progress = page.getByRole("progressbar", { name: "읽은 편지" });
  await expect.poll(() => calls(page, OPEN)).toBe(1);

  await page.keyboard.down("ArrowRight");
  for (let i = 0; i < 4; i++) await page.keyboard.down("ArrowRight"); // 누르고 있는 동안 repeat 이벤트
  await page.keyboard.up("ArrowRight");
  await expect(progress).toHaveAttribute("aria-valuenow", "2");
  await expect.poll(() => calls(page, OPEN)).toBe(2); // 중간 편지는 열지 않았어요
  await page.waitForTimeout(500);
  await expect(progress).toHaveAttribute("aria-valuenow", "2");
  expect(await calls(page, OPEN)).toBe(2);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible(); // C05
});

test("12d. 편지 밖(화면 아래쪽 빈 곳)에서 밀어도 넘어가요", async ({ page }) => {
  await openViewer(page);
  const progress = page.getByRole("progressbar", { name: "읽은 편지" });
  await page.mouse.move(340, 600);
  await page.mouse.down();
  await page.mouse.move(60, 600, { steps: 6 }); // 왼쪽으로 밀기 = 다음 편지
  await page.mouse.up();
  await expect(progress).toHaveAttribute("aria-valuenow", "2");
});

test("12b. 마지막 편지 안내 · 다 읽기 · 마지막 다음 대기 중 입력 차단", async ({ page }) => {
  const total = await openViewer(page);
  for (let i = 0; i < total - 1; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("progressbar", { name: "읽은 편지" })).toHaveAttribute("aria-valuenow", String(total));
  await expect(page.getByText("마지막 편지예요. 한 번 더 넘기면 다 읽어요")).toBeVisible();

  const before = await calls(page, MAP);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight"); // 받는 중에 또 눌러도 무시
  await page.keyboard.press("ArrowLeft"); // 이전으로도 안 가요
  await expect(page.getByRole("heading", { name: new RegExp(`${total}통,\\s*다 읽었어요`) })).toBeVisible();
  expect(await calls(page, MAP) - before).toBe(1);
});

test("12c. 마지막 다음을 받다 실패하면 토스트, 다시 누르면 넘어가요", async ({ page }) => {
  const total = await openViewer(page);
  for (let i = 0; i < total - 1; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByText("마지막 편지예요")).toBeVisible();
  await failNext(page, MAP, 2); // 쿼리 기본 재시도 1회까지 실패시켜요
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("확인하지 못했어요. 다시 눌러 주세요")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("progressbar", { name: "읽은 편지" })).toHaveAttribute("aria-valuenow", String(total)); // 뷰어에 남아요
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: new RegExp(`${total}통,\\s*다 읽었어요`) })).toBeVisible();
});

test("13c. 개봉 편지는 4분 안에는 다시 열지 않고, 지나면 다시 받아요 (가짜 시계)", async ({ page }) => {
  await page.clock.install();
  await page.clock.resume(); // 시계는 흐르되 fastForward 로 건너뛸 수 있게
  await openViewer(page);
  await expect.poll(() => calls(page, OPEN)).toBe(1);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "편지 열기" }).click();
  await expect(page.getByRole("progressbar", { name: "읽은 편지" })).toBeVisible();
  await page.waitForTimeout(600);
  expect(await calls(page, OPEN)).toBe(1); // 신선해서 그대로 써요

  await page.keyboard.press("Escape");
  await page.clock.fastForward("04:30");
  await page.getByRole("button", { name: "편지 열기" }).click();
  await expect.poll(() => calls(page, OPEN)).toBe(2); // 사진 주소 5분 만료 전에 새 주소
});

test("12e. 개봉 뒤 관리 링크를 새로 받으면 「12월 25일」 대신 개봉 뒤 문구가 떠요", async ({ page }) => {
  const total = await openViewer(page);
  for (let i = 0; i < total; i++) await page.keyboard.press("ArrowRight"); // 끝까지 넘겨 다 읽기 화면으로
  await page.getByRole("button", { name: "관리 링크 새로 받기" }).click();
  await page.getByRole("button", { name: "새로 받기", exact: true }).click();
  await expect(page.getByRole("heading", { name: /새 관리 링크로\s*언제든 열어요/ })).toBeVisible();
  await expect(page.getByText("12월 25일에 열어요")).toBeHidden();
});
