import { breakImages, calls, expect, photoPins, test } from "./fixtures";
import { OWNER_MAP_ID, url } from "./servers";

test.use({ baseURL: url("default") });

const MAP = new RegExp(`/api/milemaps/${OWNER_MAP_ID}$`);
// 3D 지도(MapScene)는 사진을 그리지 않아 이 시나리오가 /map 에서 일어나지 않아요. 누끼 기능을 걷어내는 정리 PR 에서 이 파일을 지워요
const pinImgs = (page: import("@playwright/test").Page) => page.locator("button img, [class*=marker] img");

test.fixme("13a. 사진 주소가 만료되면 마일섬을 1번 다시 받아 새 주소로 바꿔요", async ({ page }) => {
  await photoPins(page);
  await breakImages(page, 1); // 첫 응답만 깨진 주소, 재조회 응답은 정상
  await page.goto("/map");
  await expect.poll(() => calls(page, MAP)).toBe(2);
  const first = pinImgs(page).first();
  await expect(first).toHaveAttribute("src", /v=ok/); // 새 주소로 교체
  await expect.poll(() => first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.waitForTimeout(2_000);
  expect(await calls(page, MAP)).toBe(2); // 핀이 여러 개여도 재조회는 한 번
});

test.fixme("13b. 새 주소도 실패하면 같은 파일은 1분 안에 다시 받지 않아요(재조회 1번뿐)", async ({ page }) => {
  await photoPins(page);
  await breakImages(page); // 계속 깨짐
  await page.goto("/map");
  await expect.poll(() => calls(page, MAP)).toBe(2);
  await page.waitForTimeout(5_000);
  expect(await calls(page, MAP)).toBe(2); // 폭주 없음(1분 제한)
  // RemoteImage 에는 기본 그림(fallback)이 없어서 깨진 채로 둬요
  await expect(pinImgs(page).first()).toHaveAttribute("src", /v=broken/);
});
