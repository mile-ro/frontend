import { expect, test } from "./fixtures";
import { pickRegion } from "./flows";
import { url } from "./servers";

test.use({ baseURL: url("newUser") });

test("14a. 이름 20자: 이모지는 UTF-16 길이로 세서 10개 = 20 으로 가득 차요 · 힌트에 이름이 바로 보여요", async ({ page }) => {
  await page.goto("/start");
  const name = page.getByRole("textbox", { name: "내 이름" });
  await expect(page.getByText("친구들에게 “To. 산타”로 보여요")).toBeVisible();
  await name.pressSequentially("😀".repeat(10));
  await name.pressSequentially("😀"); // 가득 차서 더 안 들어가요
  await expect(name).toHaveValue("😀".repeat(10));
  await expect(page.getByText(`친구들에게 “To. ${"😀".repeat(10)}”로 보여요`)).toBeVisible();
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("heading", { name: /기준 위치를 어디로 할까요/ })).toBeVisible();
});

test("14b. 이름 단계: 「이미 마일섬이 있으신가요?」 링크, 비어 있으면 안내", async ({ page }) => {
  await page.goto("/start");
  await page.getByRole("textbox", { name: "내 이름" }).press("Enter"); // 「다음」은 aria-disabled 라 클릭 대신 폼 제출
  await expect(page.getByText("이름을 써 주세요")).toBeVisible();
  await page.getByRole("link", { name: "이미 마일섬이 있으신가요?" }).click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(page.getByRole("heading", { name: /이 기기엔\s*마일섬이 없어요/ })).toBeVisible();
});

test("14c. 위치 단계: 지역을 고르면 그 줄이 선택되고, 하드웨어 뒤로가기로 이름 단계로 돌아와요 @webkit", async ({ page }) => {
  await page.goto("/start");
  await page.getByRole("textbox", { name: "내 이름" }).fill("산타");
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("button", { name: "마일섬 만들기" })).toBeVisible();
  await pickRegion(page, "마포", /서울 마포구/);
  await expect(page.getByRole("button", { name: /서울 마포구/ }).first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "마일섬 만들기" })).not.toHaveAttribute("aria-disabled", "true");

  await page.goBack(); // 안드로이드 뒤로 키 = popstate
  await expect(page).toHaveURL(/\/start$/);
  await expect(page.getByRole("textbox", { name: "내 이름" })).toHaveValue("산타"); // 입력이 남아 있어요
});

test("14d. 현재 위치가 100km 밖이면 위치 실패 토스트", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 35.68, longitude: 139.69 }); // 도쿄
  await page.goto("/start");
  await page.getByRole("textbox", { name: "내 이름" }).fill("산타");
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("button", { name: "현재 위치" }).click();
  await expect(page.getByText("위치를 못 찾았어요. 직접 골라 주세요")).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeFocused();
});

test("14e. 현재 위치가 국내면 가까운 구가 골라져요", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 37.5663, longitude: 126.9019 }); // 마포
  await page.goto("/start");
  await page.getByRole("textbox", { name: "내 이름" }).fill("산타");
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("button", { name: "현재 위치" }).click();
  await expect(page.getByRole("button", { name: /마포구/ }).first()).toHaveAttribute("aria-pressed", "true");
});
