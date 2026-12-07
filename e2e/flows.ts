import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { FRIEND_MAP_ID } from "./servers";

/** 친구(커비) 마일맵에서 「편지 쓰기」 → 작성 화면까지 */
export async function startWriting(page: Page) {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}/write$`));
  return page.getByRole("textbox", { name: "커비에게 쓸 편지" });
}

/** 작성 → 오브제 → 위치. 마지막은 봉인 단계에서 멈춰요 */
export async function writeToSealStep(page: Page, content = "메리 크리스마스!") {
  const body = await startWriting(page);
  await body.fill(content);
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await page.getByRole("button", { name: "봉투에 담기" }).click();
  await pickRegion(page, "마포", "서울 마포구");
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("button", { name: "봉인하기" })).toBeVisible();
}

export async function pickRegion(page: Page, query: string, label: string | RegExp) {
  await page.getByRole("searchbox", { name: "동네, 구 이름" }).fill(query);
  await page.getByRole("button", { name: label }).first().click();
}

/** new-user 서버: /start 에서 이름 · 지역을 골라 마일맵을 만들어요 → /map?new=1 (관리 링크 저장 시트) */
export async function createMap(page: Page, name = "산타") {
  await page.goto("/start");
  await page.getByRole("textbox", { name: "내 이름" }).fill(name);
  await page.getByRole("button", { name: "다음" }).click();
  await pickRegion(page, "마포", /서울 마포구/);
  await page.getByRole("button", { name: /마일맵 만들기/ }).click();
  await expect(page).toHaveURL(/\/map/);
}
