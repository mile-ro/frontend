import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { FRIEND_MAP_ID } from "./servers";

/** 친구(커비) 마일섬에서 「편지 쓰기」 → 첫 단계(B2 마일로 고르기, 기본 마일로)까지 */
export async function openWrite(page: Page) {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "편지 쓰기" }).click(); // 목업 사용자는 내 마일섬이 있어서 먼저 물어요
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
export async function createMap(page: Page, name = "산타", enter = true) {
  if (enter) await page.goto("/start"); // 새로 열면 failNext 가 지워져서, 미리 걸어 둔 테스트는 건너뛰어요
  await page.getByRole("textbox", { name: "내 이름" }).fill(name);
  await page.getByRole("button", { name: "다음" }).click();
  await pickRegion(page, "마포", /서울 마포구/);
  await page.getByRole("button", { name: /마일섬 만들기/ }).click();
  await expect(page).toHaveURL(/\/map/);
}

/** 12/25 처음 읽기 위쪽의 「1/10」. 화면 읽기용 이름(「10통 중 1통째」)으로 찾아요 */
export const readCount = (page: Page) => page.getByLabel(/^\d+통 중 \d+통째$/);
export const expectRead = (page: Page, total: number, read: number) =>
  expect(readCount(page)).toHaveAttribute("aria-label", `${total}통 중 ${read}통째`);

/** /map/open 에서 「편지 열기」 → 첫 편지. 받은 편지 수를 돌려줘요(목업 데이터가 바뀌어도 맞게) */
export async function openLetters(page: Page) {
  await page.goto("/map/open");
  await page.getByRole("button", { name: "편지 열기" }).click();
  await expect(readCount(page)).toHaveText(/^1\/\d+$/);
  return Number((await readCount(page).innerText()).split("/")[1]);
}

/**
 * 마지막 편지까지 「›」로 넘겨요. 편지가 열리기 전에는 「›」가 막혀 있어서 하나씩 기다려요.
 * 헤드리스 3D 는 소프트웨어로 그려 한 장면에 0.2초 넘게 걸려요. 10통을 넘기는 데만 40초 남짓이라,
 * 여러 워커가 함께 돌면 기본 60초를 넘겨서 이 흐름을 쓰는 테스트는 시간을 3배로 둬요
 */
export async function readToLast(page: Page, total: number, from = 1) {
  test.slow();
  for (let read = from + 1; read <= total; read++) {
    await page.getByRole("button", { name: "다음 편지" }).click();
    await expectRead(page, total, read);
  }
  await expect(page.getByRole("button", { name: "다 읽었어요" })).toBeEnabled();
}

/** 다 읽은 뒤 마일로의 인사. 말풍선을 누르면 글자가 바로 다 나오고, 또 누르면 다음 말로 넘어가요 */
export const closingMilo = (page: Page) => page.getByRole("dialog", { name: "마일로의 인사" });
export async function passClosingMilo(page: Page) {
  const line = closingMilo(page).locator("p");
  await expect(line).toBeVisible();
  for (let i = 0; i < 3; i++) await line.click(); // 글자 모두 보기 → 다음 말 → 글자 모두 보기
  await expect(closingMilo(page).getByRole("button", { name: "내 마일섬으로" })).toBeEnabled();
}
