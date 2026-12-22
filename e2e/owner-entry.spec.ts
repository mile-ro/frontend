import { expect, loseSession, test } from "./fixtures";
import { OWNER_MAP_ID, url } from "./servers";

test.describe("세션 없음", () => {
  test.use({ baseURL: url("noSession") });

  test("6a. /map 은 관리 링크 입력(C09)을 보여 줘요", async ({ page }) => {
    await page.goto("/map");
    await expect(page.getByRole("heading", { name: /이 기기엔\s*마일섬이 없어요/ })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "관리 링크" })).toBeVisible();
    await expect(page.getByRole("button", { name: "열기" })).toBeVisible();
  });

  test("6b. 쿠키를 잃은 주인이 자기 공유 링크로 와도 「나도 받아 보기」 → 「이미 마일섬이 있으신가요?」로 C09 에 가요 (isOwner=false)", async ({ page }) => {
    await page.goto(`/c/${OWNER_MAP_ID}`);
    await expect(page.getByRole("button", { name: "이미 있어요" })).toHaveCount(0);
    await page.getByRole("button", { name: "나도 받아 보기" }).click();
    await expect(page).toHaveURL(/\/start$/);
    await page.getByRole("link", { name: "이미 마일섬이 있으신가요?" }).click();
    await expect(page).toHaveURL(/\/map$/);
    await expect(page.getByRole("heading", { name: /이 기기엔\s*마일섬이 없어요/ })).toBeVisible();
  });
});

test.describe("세션 있음", () => {
  test.use({ baseURL: url("default") });

  test("6c. 쓰다가 쿠키를 잃으면(401) 지도에 멈추지 않고 C09 로 가요", async ({ page }) => {
    await page.goto("/map");
    await expect(page.getByRole("button", { name: "편지 받기" })).toBeVisible();
    await loseSession(page);
    await page.getByRole("button", { name: "내 마일섬 메뉴" }).click();
    await page.getByRole("button", { name: /관리 링크 새로 받기/ }).click();
    await page.getByRole("button", { name: "새로 받기", exact: true }).click();
    await expect(page.getByRole("heading", { name: /이 기기엔\s*마일섬이 없어요/ })).toBeVisible();
  });
});

test.describe("처음 온 사람", () => {
  test.use({ baseURL: url("newUser") });

  test("7. 랜딩 → /start → 뒤로 가기 하면 「내 마일섬 만들기」가 다시 동작해요 @webkit", async ({ page }) => {
    await page.goto("/");
    const create = page.getByRole("button", { name: "내 마일섬 만들기" });
    await create.click();
    await expect(page).toHaveURL(/\/start$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(create).not.toHaveAttribute("aria-busy", "true");
    await create.click();
    await expect(page).toHaveURL(/\/start$/);
  });
});
