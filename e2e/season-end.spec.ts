import { expect, failNext, test } from "./fixtures";
import { FRIEND_MAP_ID, url } from "./servers";

test.describe("시즌 종료", () => {
  test.use({ baseURL: url("seasonEnded") });

  test("첫 화면은 종료 화면이고 「받은 편지 보기」 → 관리 링크 입력 → 「처음으로」로 돌아와요", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /편지를 모두\s*전해 드렸어요/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "내 마일섬 만들기" })).toHaveCount(0);
    await page.getByRole("button", { name: "받은 편지 보기" }).click();
    await expect(page.getByRole("textbox", { name: "관리 링크" })).toBeVisible();
    await expect(page.getByRole("button", { name: "새로 만들기" })).toHaveCount(0);
    await page.getByRole("button", { name: "처음으로" }).click();
    await expect(page.getByRole("heading", { name: /편지를 모두\s*전해 드렸어요/ })).toBeVisible();
  });

  test("/start 로 바로 와도 만들기 대신 종료 화면이 나와요", async ({ page }) => {
    await page.goto("/start");
    await expect(page).toHaveURL(/:\d+\/$/);
    await expect(page.getByRole("button", { name: "받은 편지 보기" })).toBeVisible();
  });

  test("내 정보를 받지 못해도 종료 화면에 머물고 버튼이 동작해요", async ({ page }) => {
    await page.goto("/map"); // 목업을 먼저 불러와 실패를 걸어 둬요
    await failNext(page, /\/api\/me$/, 5);
    await page.getByRole("button", { name: "처음으로" }).click();
    await page.getByRole("button", { name: "받은 편지 보기" }).click();
    await expect(page).toHaveURL(/\/map$/);
  });

  test("친구 마일섬: 「나도 받아 보기」 대신 「받은 편지 보기」 → 관리 링크 입력", async ({ page }) => {
    await page.goto(`/c/${FRIEND_MAP_ID}`);
    await expect(page.getByRole("button", { name: "나도 받아 보기" })).toHaveCount(0);
    await page.getByRole("button", { name: "받은 편지 보기" }).click();
    await expect(page.getByRole("textbox", { name: "관리 링크" })).toBeVisible();
  });
});
