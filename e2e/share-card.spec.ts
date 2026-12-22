import { expect, test } from "./fixtures";
import { url } from "./servers";

test.use({ baseURL: url("default") });

test("「카드 저장하기」: 공유창이 끝나면, 저장했는지 알 수 없으니 저장했다고 단정하지 않아요", async ({ page }) => {
  // 자동 테스트 브라우저에는 기기 공유창이 없어서, 동작을 마친 것처럼 바로 성공하게 해요
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: () => Promise.resolve(), configurable: true });
    // 영상(#195)은 만들지 않는 브라우저로: 이 테스트는 그림 카드 저장을 봐요
    Object.defineProperty(window, "VideoEncoder", { value: undefined, configurable: true });
  });
  await page.goto("/map");
  await page.getByRole("button", { name: "편지 받기" }).click();
  await page.getByRole("button", { name: "인스타 스토리에 올리기" }).click();
  await page.getByRole("button", { name: "카드 저장하기" }).click();
  await expect(page.getByText("저장했다면 사진첩에서 확인해 주세요")).toBeVisible();
  await expect(page.getByText("카드를 저장했어요")).toHaveCount(0);
});
