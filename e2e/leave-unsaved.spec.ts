import { expect, failNext, test } from "./fixtures";
import { startWriting } from "./flows";
import { FRIEND_MAP_ID, url } from "./servers";
import type { Page } from "@playwright/test";

test.use({ baseURL: url("default") });

const dialog = (page: Page) => page.getByRole("alertdialog", { name: "작성 중인 글이 저장되지 않았어요" });
const firstStep = (page: Page) => page.getByRole("button", { name: "마일로 요정에게 보내기" });

/** 저장에 실패한 채 첫 단계(마일로 고르기)까지 휴대폰 뒤로 가기로 돌아가요 */
async function backToFirstStep(page: Page) {
  const body = await startWriting(page);
  await failNext(page, /\/api\/letters\/\d+$/, 100);
  await body.fill("저장 안 된 글");
  await expect(page.getByText("저장하지 못했어요")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "이름" })).toBeVisible();
  await page.goBack();
  await expect(firstStep(page)).toBeVisible();
}

test("저장 안 된 글: 첫 단계에서 휴대폰 뒤로 가기도 먼저 묻고, 「계속 쓸게요」면 글이 남아요 @webkit", async ({ page }) => {
  await backToFirstStep(page);
  for (let i = 0; i < 2; i++) { // 계속 쓰기를 고른 뒤에 또 눌러도 다시 물어요
    await page.goBack();
    await expect(dialog(page)).toBeInViewport({ ratio: 0.9 }); // 화면 밖에 그려진 적이 있어서 보이는 자리인지까지 봐요
    await dialog(page).getByRole("button", { name: "계속 쓸게요" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}/write$`));
  }

  // 저장이 다시 되면 이어서 쓰고, 단계마다 뒤로 가기도 그대로예요
  await page.evaluate(() => { (window as unknown as { __fail: unknown[] }).__fail.length = 0; });
  await firstStep(page).click();
  await expect(page.getByRole("textbox", { name: "이름" })).toBeVisible();
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("nickname");
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("button", { name: "마포구에서 보내기" }).click();
  await expect(page.getByRole("textbox", { name: "커비에게 쓸 편지" })).toHaveValue("저장 안 된 글");
  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible();
});

test("저장 안 된 글: 휴대폰 뒤로 가기 → 「나갈게요」, 화면 「뒤로」 → 「나갈게요」 모두 친구 마일섬으로 나가요 @webkit", async ({ page }) => {
  for (const how of ["phone", "button"]) {
    await backToFirstStep(page);
    if (how === "phone") await page.goBack();
    else await page.getByRole("button", { name: "뒤로" }).click();
    await dialog(page).getByRole("button", { name: "나갈게요" }).click();
    await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
    await expect(page.getByRole("button", { name: "편지 쓰기" })).toBeVisible();
  }
});
