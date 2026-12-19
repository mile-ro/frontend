import { calls, expect, test } from "./fixtures";
import { FRIEND_MAP_ID, url } from "./servers";

test("3D 를 못 그리면: 친구 마일섬에서 「3D 로 다시 보기」가 아래 판에 가려지지 않고 눌려요", async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    (window as unknown as { __noGl: boolean }).__noGl = true;
    // @ts-expect-error WebGL 을 못 쓰는 브라우저 흉내
    HTMLCanvasElement.prototype.getContext = function (type: string, ...rest) {
      return (window as unknown as { __noGl: boolean }).__noGl && /webgl/.test(type) ? null : orig.call(this, type, ...rest);
    };
  });
  await page.goto(`${url("default")}/c/${FRIEND_MAP_ID}`);
  const again = page.getByRole("button", { name: "3D 로 다시 보기" });
  await expect(again).toBeVisible();
  await expect(page.getByRole("button", { name: "편지 쓰기" })).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __noGl: boolean }).__noGl = false; });
  await again.click(); // 가려져 있으면 눌리지 않아 실패해요
  await expect(again).toHaveCount(0);
});

test("받은 편지 사진을 계속 못 불러오면 깨진 그림 대신 안내가 보이고, 편지는 그대로 읽혀요", async ({ page }) => {
  // 목업 편지에는 사진이 없어서 응답에 만료된 주소의 사진을 넣어요. 새로 받아도 계속 깨져요
  await page.addInitScript(() => {
    const text = Response.prototype.text;
    let n = 0;
    Response.prototype.text = async function (this: Response) {
      const body = await text.call(this);
      return body.replace('"photo":null', () => `"photo":{"url":"https://photos.e2e.test/letter.svg?v=broken${n++}","layout":{"x":0,"y":0,"scale":1}}`);
    };
  });
  await page.goto(`${url("afterOpen")}/map/open`);
  await page.getByRole("button", { name: "편지 열기" }).click();
  await expect(page.getByText("사진을 불러오지 못했어요")).toBeVisible();
  await expect(page.getByRole("img", { name: "편지에 붙인 사진" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^To\./ })).toBeVisible();
  await page.waitForTimeout(2_000);
  expect(await calls(page, /\/api\/letters\/\d+\/open/)).toBeLessThanOrEqual(2); // 새 주소는 한 번만 다시 받아요
  await expect(page.getByText("사진을 불러오지 못했어요")).toBeVisible();
});
