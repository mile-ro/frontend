import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { FRIEND_MAP_ID } from "./servers";

/** 친구(커비) 마일섬에서 「편지 쓰기」 → 첫 단계(B2 마일로 고르기, 기본 마일로)까지 */
export async function openWrite(page: Page) {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}/write$`));
  await expect(page.getByRole("button", { name: "마일로 요정에게 보내기" })).toBeVisible();
}
/** 첫 단계가 마일로 고르기라 openWrite 와 같아요 */
export const openObjectStep = openWrite;

/** 마일로(기본) → 닉네임 정하기까지. 이름표 입력 칸을 돌려줘요 */
export async function openNicknameStep(page: Page) {
  await openWrite(page);
  await page.getByRole("button", { name: "마일로 요정에게 보내기" }).click();
  const name = page.getByRole("textbox", { name: "이름" });
  await expect(name).not.toHaveValue("");
  return name;
}

/** 마일로(기본) → 닉네임(그대로) → 위치(마포) → 편지 쓰기 화면까지. 본문 칸을 돌려줘요 */
export async function startWriting(page: Page) {
  await openNicknameStep(page);
  await page.getByRole("button", { name: "다음" }).click();
  await pickRegion(page, "마포", "서울 마포구");
  await page.getByRole("button", { name: "마포구에서 보내기" }).click();
  const body = page.getByRole("textbox", { name: "커비에게 쓸 편지" });
  await expect(body).toBeVisible();
  return body;
}

export const envelope = (page: Page) => page.getByRole("button", { name: "봉투를 눌러 편지 전달하기" });

/** 편지 쓰기까지 가서 본문을 적고 「다 썼어요」. 마지막은 전달 단계에서 멈춰요 */
export async function writeToSealStep(page: Page, content = "메리 크리스마스!") {
  const body = await startWriting(page);
  await body.fill(content);
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await expect(envelope(page)).toBeVisible();
}

/** 전달: 봉투 버튼을 키보드로 눌러요(Enter). 꾹 누르기 · 쓸어 올리기는 visitor-write 에서 따로 봐요 */
export async function sendLetter(page: Page) {
  await envelope(page).focus();
  await page.keyboard.press("Enter");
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
