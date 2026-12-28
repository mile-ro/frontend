import { expect, test } from "@playwright/test";
import { url } from "./servers";

test.use({ baseURL: url("presoma") });

test("팀 · 이름을 골라 캐릭터를 만들면 명부에 올라가요", async ({ page }) => {
  await page.goto("/presoma");
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /커비/ }).click();
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();

  await expect(page.getByRole("alertdialog")).toContainText("12월 29일 0시");
  await page.getByRole("button", { name: /나와의 채팅/ }).click(); // 키가 없어 복사로 대신해요
  await page.getByRole("button", { name: "닫기" }).click();

  await expect(page.getByRole("heading", { name: "커비팀의 커비" })).toBeVisible();
  await expect(page.getByRole("button", { name: "나 · 커비" })).toBeVisible(); // 3D 섬에 내 캐릭터
});

// 목업: 명부 섬을 빌려 쓰면 카일(b32) · 테리 멘토님(mt0)이 먼저 입장해 있어요 (shared/api/mock/data.ts). 목업은 12/25 0시에 쓰기를 닫아서 그 전 시각으로 봐요
test("다른 사람 봉투를 눌러 편지를 쓰고 보내면, 봉투가 날아간 뒤 그 사람 봉투가 다시 뜨지 않아요", async ({ page }) => {
  await page.goto("/presoma?mockNow=2026-12-20T15:30:00%2B09:00");
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /우찬/ }).click();
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();
  await page.getByRole("button", { name: /나와의 채팅/ }).click();
  await page.getByRole("button", { name: "닫기" }).click();

  await page.getByRole("button", { name: /3번 부스/ }).click();
  await page.getByRole("button", { name: "카일", exact: true }).click();
  await page.getByRole("button", { name: "카일의 봉투 열기" }).click();

  const box = page.getByRole("textbox", { name: "카일에게 쓸 편지" });
  await expect(box).toHaveAttribute("maxlength", "1000");
  await box.fill("카일 고마워");
  await page.getByRole("radio", { name: "산타" }).click();
  await page.keyboard.press("Escape"); // 닫았다 열어도 쓰던 글이 남아요
  await page.getByRole("button", { name: "카일의 봉투 열기" }).click();
  await expect(box).toHaveValue("카일 고마워");
  await expect(page.getByRole("radio", { name: "산타" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "전달하기" }).click();
  await expect(page.getByText("카일님에게 편지를 전달했어요")).toBeVisible();

  await expect(page.getByRole("button", { name: "카일의 봉투 열기" })).toHaveCount(0); // 보낸 봉투는 날아가 받는 캐릭터에게 안긴 뒤 사라져요
  await page.getByRole("button", { name: "전체 보기" }).click(); // 부스 이름표는 전체 보기에서 보여요
  await expect(page.getByRole("button", { name: /3번 부스.*편지 1통/ })).toBeVisible();
});

test("멘토님께는 한 줄(60자)만, 내 봉투는 열리기 전이면 남은 시간을 알려요", async ({ page }) => {
  await page.goto("/presoma?mockNow=2026-12-20T15:30:00%2B09:00");
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /우찬/ }).click();
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();
  await page.getByRole("button", { name: /나와의 채팅/ }).click();
  await page.getByRole("button", { name: "닫기" }).click();

  await page.getByRole("button", { name: /^멘토님/ }).click();
  await page.getByRole("button", { name: "테리", exact: true }).click();
  await page.getByRole("button", { name: "테리의 봉투 열기" }).click();
  await expect(page.getByRole("textbox", { name: "테리에게 쓸 편지" })).toHaveAttribute("maxlength", "60");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "전체 보기" }).click();
  await page.getByRole("button", { name: "나 · 우찬" }).click();
  await page.getByRole("button", { name: "우찬의 봉투 열기" }).click();
  await expect(page.getByText(/\d+(일|시간|분)( \d+(시간|분))? 뒤에 열려요/)).toBeVisible();
});

test("명부에 편지를 보냈는데 내 섬이 안 올라가면 운영진에게 알리라고 해요", async ({ page }) => {
  await page.goto("/presoma");
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /커비/ }).click();
  await page.evaluate(() => Object.assign(window, { __mockWrote: true })); // 명부 섬에 이미 보낸 상태(ALREADY_WROTE)
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();
  await page.getByRole("button", { name: /나와의 채팅/ }).click();
  await page.getByRole("button", { name: "닫기" }).click();

  await expect(page.getByText("운영진에게 알려 주세요")).toBeVisible();
});

test("카톡으로 보내지 못해도 관리 링크를 복사하고 행사장에 들어가요", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/presoma");
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /커비/ }).click();
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();

  await page.getByRole("button", { name: "링크 복사하기" }).click();
  await expect(page.getByText("링크를 복사했어요")).toBeVisible();
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("/m/");
  await page.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("heading", { name: "커비팀의 커비" })).toBeVisible();
});

test("카톡 새 창이 막혀 화면이 카카오 페이지로 바뀌어도, 돌아오면 관리 링크를 다시 챙길 수 있어요", async ({ page }) => {
  await page.goto("/presoma");
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /커비/ }).click();
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();

  await page.goto("about:blank");
  await page.goBack();
  await page.getByRole("button", { name: "링크 복사하기" }).click();
  await page.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  expect(await page.evaluate(() => Object.values(sessionStorage).filter((v) => v.includes("/m/")))).toEqual([]); // 챙긴 뒤에는 남기지 않아요
});

test("후기 부스는 캐릭터 고르기에 없고, 센터에게 한 줄(60자)로 후기를 써요", async ({ page }) => {
  await page.goto("/presoma?mockNow=2026-12-20T15:30:00%2B09:00");
  await expect(page.getByRole("button", { name: /커비팀/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /후기 부스/ })).toHaveCount(0);
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /우찬/ }).click();
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();
  await page.getByRole("button", { name: /나와의 채팅/ }).click();
  await page.getByRole("button", { name: "닫기" }).click();

  await page.getByRole("button", { name: /^후기 부스 편지/ }).click();
  await page.getByRole("button", { name: "센터", exact: true }).click();
  await page.getByRole("button", { name: "센터의 봉투 열기" }).click();
  await expect(page.getByRole("textbox", { name: "센터에게 쓸 편지" })).toHaveAttribute("maxlength", "60");
});

test("3D 를 못 그리면 뜨는 목록에서 후기 부스는 입장 인원을 세지 않아요", async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error WebGL 을 못 쓰는 브라우저 흉내
    HTMLCanvasElement.prototype.getContext = function (type: string, ...rest) {
      return /webgl/.test(type) ? null : orig.call(this, type, ...rest);
    };
  });
  await page.goto("/presoma?mockNow=2026-12-20T15:30:00%2B09:00");
  await page.getByRole("button", { name: /커비팀/ }).click();
  await page.getByRole("button", { name: /우찬/ }).click();
  await page.getByRole("button", { name: "캐릭터 만들기" }).click();
  await page.getByRole("button", { name: /나와의 채팅/ }).click();
  await page.getByRole("button", { name: "닫기" }).click();

  await expect(page.getByRole("button", { name: /후기 부스.*후기 남기기/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /후기 부스.*입장/ })).toHaveCount(0);
});
