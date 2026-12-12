import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { FRIEND_MAP_ID } from "./servers";

/** 친구(커비) 마일맵에서 「편지 쓰기」 → 첫 단계(닉네임 정하기)까지 */
export async function openWrite(page: Page) {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}/write$`));
  const name = page.getByRole("textbox", { name: "이름" });
  await expect(name).not.toHaveValue("");
  return name;
}

/** 닉네임(그대로) → 마일로 고르기(B2, 기본 마일로)까지 */
export async function openObjectStep(page: Page) {
  await openWrite(page);
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("button", { name: "마일로 요정에게 보내기" })).toBeVisible();
}

/** 닉네임 → 마일로(기본) → 위치(마포) → 편지 쓰기 화면까지. 본문 칸을 돌려줘요 */
export async function startWriting(page: Page) {
  await openObjectStep(page);
  await page.getByRole("button", { name: "마일로 요정에게 보내기" }).click();
  await pickRegion(page, "마포", "서울 마포구");
  await page.getByRole("button", { name: "마포구에서 보내기" }).click();
  const body = page.getByRole("textbox", { name: "커비에게 쓸 편지" });
  await expect(body).toBeVisible();
  return body;
}

/** 편지 쓰기까지 가서 본문을 적고 「다 썼어요」. 마지막은 봉인 단계에서 멈춰요 */
export async function writeToSealStep(page: Page, content = "메리 크리스마스!") {
  const body = await startWriting(page);
  await body.fill(content);
  await page.getByRole("button", { name: "다 썼어요" }).click();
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
  await page.getByRole("button", { name: /마일섬 만들기/ }).click();
  await expect(page).toHaveURL(/\/map/);
}
