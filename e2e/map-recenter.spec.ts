import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { FRIEND_MAP_ID, url } from "./servers";

/** 섬을 확대해 「섬 전체 보기」를 띄우고, 버튼이 아래 판에 가려지지 않았는지 봐요 */
async function expectRecenterClear(page: Page) {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  const button = page.getByRole("button", { name: "섬 전체 보기" });
  await expect(async () => {
    await page.mouse.move(180, 250);
    await page.mouse.wheel(0, -400);
    await expect(button).toBeVisible({ timeout: 1000 });
  }).toPass();
  const gap = async () => {
    const b = await button.boundingBox(), p = await page.getByRole("region", { name: /편지 남기기/ }).boundingBox();
    return b && p ? p.y - (b.y + b.height) : -1;
  };
  await expect.poll(gap).toBeGreaterThanOrEqual(8);
  await button.click();
  await expect(button).toBeHidden();
}

test.describe("친구 마일섬 「섬 전체 보기」", () => {
  test.use({ baseURL: url("default") });
  test("접힌 안내 판에 가려지지 않아요", async ({ page }) => expectRecenterClear(page));
});

test.describe("0시가 지난 친구 마일섬 「섬 전체 보기」", () => {
  test.use({ baseURL: url("afterOpen") });
  test("접히지 않는 안내 판에도 가려지지 않아요", async ({ page }) => expectRecenterClear(page));
});
