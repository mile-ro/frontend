import { calls, expect, loseSession, test } from "./fixtures";
import { openObjectStep, openWrite, pickRegion, startWriting, writeToSealStep } from "./flows";
import { FRIEND_MAP_ID, url } from "./servers";

test.use({ baseURL: url("default") });

const reconnected = /이어 쓸 수 있게 다시 연결했어요/;

test("4a. 방문자 쿠키 소실: 새 초안으로 복구되고 닉네임 · 본문 · 마일로 옷 · 지역이 유지돼요", async ({ page }) => {
  const name = await openWrite(page);
  await name.fill("루돌프");
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("radio", { name: "눈사람", exact: true }).click();
  await page.getByRole("button", { name: "눈사람 요정에게 보내기" }).click();
  await pickRegion(page, "마포", /서울 마포구/);
  await page.getByRole("button", { name: "마포구에서 보내기" }).click();
  const body = page.getByRole("textbox", { name: "커비에게 쓸 편지" });
  await body.fill("쿠키를 잃어도");
  await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toBeVisible();

  await loseSession(page);
  await body.fill("쿠키를 잃어도 남아야 해요"); // 자동 저장 → 401 → 새 초안으로 복구
  await expect(page.getByText(reconnected)).toBeVisible();
  await expect(page.getByText(/이름이 .+\(으\)로 바뀌었어요/)).toBeHidden(); // 고른 닉네임도 옮겨 담아요
  await expect(page.getByText("From. 루돌프")).toBeVisible();
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await expect(page.getByRole("button", { name: "봉인하기" })).toBeVisible();
  await expect(page.getByText("From. 루돌프")).toBeVisible();

  // 되돌아가 보면 새 초안에 값이 다 옮겨져 있어요
  await page.getByRole("button", { name: "뒤로" }).click(); // 편지 쓰기
  await expect(page.getByRole("textbox", { name: "커비에게 쓸 편지" })).toHaveValue("쿠키를 잃어도 남아야 해요");
  await page.getByRole("button", { name: "뒤로" }).click(); // 위치
  await expect(page.getByRole("button", { name: /서울 마포구/ }).first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "뒤로" }).click(); // 마일로 고르기
  await expect(page.getByRole("radio", { name: "눈사람", exact: true })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "뒤로" }).click(); // 닉네임
  await expect(page.getByRole("textbox", { name: "이름" })).toHaveValue("루돌프");
});

test("4b. 복구는 최대 2회, 3번째는 복구하지 않고 에러 안내", async ({ page }) => {
  const name = await openWrite(page);
  await name.fill("세번잃는산타");

  await loseSession(page);
  await page.getByRole("button", { name: "다음" }).click(); // 1회차 복구 후 마일로 고르기 단계로
  await expect(page.getByText(reconnected)).toBeVisible();
  await page.getByRole("button", { name: "마일로 요정에게 보내기" }).click();

  await pickRegion(page, "마포", /서울 마포구/);
  await loseSession(page);
  await page.getByRole("button", { name: "마포구에서 보내기" }).click(); // 2회차 복구 후 편지 쓰기로
  const body = page.getByRole("textbox", { name: "커비에게 쓸 편지" });
  await body.fill("세 번 잃어요");
  await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toBeVisible();
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await expect(page.getByRole("button", { name: "봉인하기" })).toBeVisible();

  await loseSession(page);
  await page.getByRole("button", { name: "봉인하기" }).click(); // 3회차: 복구하지 않고 에러
  await expect(page.getByText("봉인하지 못했어요. 다시 눌러 주세요")).toBeVisible();
  await expect(page.getByText(/한 번 더 눌러 주세요/)).toBeHidden();
  expect(await calls(page, /\/api\/sessions$/)).toBe(2);
});

test("닉네임: 직접 적은 이름이 저장되고, 랜덤 뽑기로 새 이름을 받아요", async ({ page }) => {
  const name = await openWrite(page);
  const first = await name.inputValue();
  await page.getByRole("button", { name: "랜덤 뽑기" }).click();
  await expect(name).not.toHaveValue(first);
  expect(await calls(page, /\/api\/letters\/\d+\/nickname$/)).toBe(1);
  await name.fill("");
  await expect(page.getByRole("button", { name: "다음" })).toBeDisabled(); // 비었으면 aria-disabled (Enter 로 내면 토스트)
  await name.fill("눈사람");
  await expect(page.getByText("커비에게 “From. 눈사람”로 보여요")).toBeVisible();
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("button", { name: "마일로 요정에게 보내기" })).toBeVisible();
  await page.getByRole("radio", { name: "루돌프", exact: true }).click();
  await page.getByRole("button", { name: "루돌프 요정에게 보내기" }).click();
  await pickRegion(page, "마포", /서울 마포구/);
  await page.getByRole("button", { name: "마포구에서 보내기" }).click();
  // 고른 옷의 편지지가 나와요 (루돌프 → 선물 편지지)
  await expect(page.locator('article[data-paper="GIFT"]')).toBeVisible();
  // 편지지 글씨는 손글씨 Milero/Letter 22/28
  const body = page.getByRole("textbox", { name: "커비에게 쓸 편지" });
  expect(await body.evaluate((el) => [getComputedStyle(el).fontFamily, getComputedStyle(el).fontSize, getComputedStyle(el).lineHeight])).toEqual([expect.stringContaining("Ownglyph UNZ"), "22px", "28px"]);
  await expect(page.getByText("From. 눈사람")).toBeVisible();
  await expect(page.getByText("서울 마포구")).toBeVisible();
});

test("4c. 봉인 단계에서 쿠키 소실: 자동 재전송 없이 「한 번 더 눌러 주세요」", async ({ page }) => {
  await writeToSealStep(page);
  await loseSession(page);
  await page.getByRole("button", { name: "봉인하기" }).click();
  await expect(page.getByText(/한 번 더 눌러 주세요/)).toBeVisible();
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1); // 실패한 그 한 번뿐. 복구 뒤에 알아서 다시 보내지 않아요
  await expect(page.getByText(/내 편지가 떴어요/)).toBeHidden();
  await page.getByRole("button", { name: "봉인하기" }).click(); // 사용자가 직접 다시
  await expect(page.getByText(/내 편지가 떴어요/)).toBeVisible();
});

test("4c. 쓰는 중 쿠키를 잃어 복구돼도 「저장하지 못했어요」가 남지 않아요", async ({ page }) => {
  const body = await startWriting(page);
  await body.fill("처음 글");
  await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toBeVisible();
  await loseSession(page);
  await body.fill("처음 글에 이어서 더 써요"); // 자동 저장 → 401 → 새 초안으로 복구
  await expect(page.getByText(reconnected)).toBeVisible();
  await expect(page.getByText("저장하지 못했어요")).toBeHidden(); // 복구한 초안에 본문이 이미 담겨 있어서 저장할 게 없어요
});

test("5. 봉인 후: 뒤로 한 번이면 C01 로 나가고, 봉인 · 위치 단계로 안 돌아오고 재전송 · 닉네임 재뽑기가 없어요", async ({ page }) => {
  await writeToSealStep(page);
  await page.getByRole("button", { name: "봉인하기" }).click();
  await expect(page.getByText(/내 편지가 떴어요/)).toBeVisible();
  await page.goBack(); // 쓰던 단계 칸(닉네임 · 오브제 · 위치 · 본문)을 건너뛰고 한 번에
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
  await expect(page.getByRole("button", { name: "봉인하기" })).toBeHidden();
  await expect(page.getByRole("button", { name: "랜덤 뽑기" })).toBeHidden();
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1);
  expect(await calls(page, /\/api\/letters\/\d+\/nickname/)).toBe(0);
});

test("5b. 위치 단계에서 새로고침하면 그 단계로 다시 열리고, 뒤로 가면 마일로 고르기 단계예요", async ({ page }) => {
  await openObjectStep(page);
  await page.getByRole("button", { name: "마일로 요정에게 보내기" }).click();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible(); // 위치 단계
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("location");
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible(); // 닉네임으로 돌아가지 않아요
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("location");
  await page.goBack();
  await expect(page.getByRole("button", { name: "마일로 요정에게 보내기" })).toBeVisible(); // 마일로 고르기 단계
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("object");
});
