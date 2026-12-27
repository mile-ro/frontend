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
  await page.getByRole("button", { name: /커비팀/ }).click();
  await expect(page.getByRole("button", { name: /커비 \(나\).*편지 0통/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /소니.*입장 전/ })).toBeDisabled();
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
