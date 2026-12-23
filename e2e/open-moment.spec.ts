import { calls, expect, failNext, test } from "./fixtures";
import { sendLetter, startWriting, writeToSealStep } from "./flows";
import { FRIEND_MAP_ID, url } from "./servers";

test.describe("오픈 직전(NOW=12/24 23:59:55)", () => {
  test.use({ baseURL: url("nearOpen") });

  test("1. 주인: 0시가 되면 새로고침 없이 /map/open 으로 넘어가요", async ({ page }) => {
    await page.goto("/map");
    await expect(page.getByRole("timer")).toBeVisible();
    await page.evaluate(() => { (window as unknown as { __alive: boolean }).__alive = true; });
    await expect(page).toHaveURL(/\/map\/open$/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __alive?: boolean }).__alive)).toBe(true); // 풀 리로드가 아니었어요
  });

  test("1b. 주인: 메뉴를 열어 둔 채 0시가 돼도 빈 화면에 멈추지 않고 /map/open 으로 넘어가요", async ({ page }) => {
    await page.goto("/map");
    await page.getByRole("button", { name: "내 마일섬 메뉴" }).click();
    await expect(page.getByRole("button", { name: /관리 링크 새로 받기/ })).toBeVisible();
    await expect(page).toHaveURL(/\/map\/open$/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible();
  });

  test("2. 방문자: 0시가 되면 「편지 쓰기」가 사라지고 닫힘 안내가 떠요", async ({ page }) => {
    await page.goto(`/c/${FRIEND_MAP_ID}`);
    const write = page.getByRole("button", { name: "편지 쓰기" });
    await expect(write).toBeVisible();
    await expect(write).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText("편지를 받는 시간이")).toBeVisible();
  });
});

test.describe("쓰는 중에 오픈(NOW=12/24 23:59:30)", () => {
  test.use({ baseURL: url("nearOpenWriting") });

  test("3. 쓰던 중 0시가 지나면 토스트 뒤 C01 로 돌아가요", async ({ page }) => {
    test.setTimeout(90_000); // 30초 전에서 시작해요
    const body = await startWriting(page);
    await body.fill("쓰는 중에 열려 버렸어요");
    await expect(page.getByText("받는 시간이 끝났어요")).toBeVisible({ timeout: 45_000 });
    await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
    await expect(page.getByText("편지를 받는 시간이")).toBeVisible();
  });

  test("3c. 주인: 0시에 내 정보를 다시 받지 못해도 개봉 화면이 그대로 보여요", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/map");
    await expect(page.getByRole("timer")).toBeVisible();
    const before = await calls(page, /\/api\/me$/);
    await failNext(page, /\/api\/me$/, 999); // 30초가 지나 0시에 넘어갈 때 다시 받아요
    await expect(page).toHaveURL(/\/map\/open$/, { timeout: 45_000 });
    await expect.poll(() => calls(page, /\/api\/me$/)).toBe(before + 2); // 한 번 더 해 보고도 실패
    await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible();
    await expect(page.getByText("불러오지 못했어요")).toBeHidden();
  });

  test("3b. 이미 봉인한 사람(C04)은 오픈이 지나도 그대로 남아요", async ({ page }) => {
    test.setTimeout(90_000);
    await writeToSealStep(page);
    await sendLetter(page);
    await expect(page.getByText(/내 요정이 떴어요/)).toBeVisible();
    await page.waitForTimeout(31_000); // 시작한 지 30초 안에 봉인했으니 이제 0시가 지났어요
    await expect(page.getByText(/내 요정이 떴어요/)).toBeVisible();
    await expect(page.getByText("받는 시간이 끝났어요")).toBeHidden();
    await expect(page).toHaveURL(/\/write$/);
  });
});
