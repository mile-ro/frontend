import { expect, test } from "./fixtures";
import { url } from "./servers";

test.use({ baseURL: url("default") });

test("겹친 창: 캡처 → 인스타 안내 → 편지 받기 첫 화면 → 섬 순서로 뒤로 한 번에 하나씩 닫혀요 @webkit", async ({ page }) => {
  // 안드로이드 인스타 인앱처럼 파일 공유가 안 되는 브라우저 → 「카드 캡처하기」
  await page.addInitScript(() => { Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }); });
  await page.goto("/map");
  await page.getByRole("button", { name: "편지 받기" }).click();
  const insta = page.getByRole("button", { name: "인스타 스토리에 올리기" });
  await insta.click();
  const capture = page.getByRole("button", { name: "카드 캡처하기" });
  await capture.click();
  const full = page.getByRole("dialog", { name: "캡처용 스토리 카드" });
  await expect(full).toBeVisible();

  await page.goBack();
  await expect(full).toBeHidden();
  await expect(capture).toBeVisible();
  await page.goBack();
  await expect(capture).toBeHidden();
  await expect(insta).toBeVisible();
  await page.goBack();
  await expect(insta).toBeHidden();
  await expect(page).toHaveURL(/\/map$/);
});
