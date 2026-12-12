import { expect, showArrivals, test } from "./fixtures";
import { url } from "./servers";

/** A8 편지 도착 팝업. 목업 혜지 마일섬의 편지 10통(12/2 ~ 12/14) 기준 */
test.use({ baseURL: url("default") });

test("A8. 여러 통: 가장 먼저 온 사람 외 n명 · 닫으면 다시 안 떠요", async ({ page }) => {
  await showArrivals(page);
  await page.goto("/map");
  const popup = page.getByRole("alertdialog", { name: /루돌프 외 9명이\s*편지를 두고갔어요!/ });
  await expect(popup).toBeVisible();
  await expect(popup.getByText("지금 섬에서 확인해보세요")).toBeVisible();
  await popup.getByRole("button", { name: "마일섬에서 보기" }).click();
  await expect(popup).toBeHidden();
  await page.goto("/"); // 같은 기기로 다시 들어와도 같은 편지로는 안 떠요
  await page.goto("/map");
  await expect(page.getByRole("button", { name: "내 마일섬 메뉴" })).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("A8. 한 통: 「방금 ○○가」 + 보낸 지역", async ({ page }) => {
  await showArrivals(page, "2026-12-13T00:00:00+09:00"); // 그 뒤로 온 편지는 로보(강남구, 12/14) 하나
  await page.goto("/map");
  const popup = page.getByRole("alertdialog", { name: /방금 로보가\s*편지를 두고갔어요!/ });
  await expect(popup).toBeVisible();
  await expect(popup.getByText("서울 강남구에서 보냄")).toBeVisible();
});
