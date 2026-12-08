import { calls, expect, loseSession, test } from "./fixtures";
import { pickRegion, startWriting, writeToSealStep } from "./flows";
import { FRIEND_MAP_ID, url } from "./servers";

test.use({ baseURL: url("default") });

const reconnected = /이어 쓸 수 있게 다시 연결했어요\. 이름이 .+\(으\)로 바뀌었어요/;

test("4a. 방문자 쿠키 소실: 새 초안으로 복구되고 본문 · 오브제 · 지역이 유지돼요", async ({ page }) => {
  const body = await startWriting(page);
  await body.fill("쿠키를 잃어도 남아야 해요");
  await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toBeVisible();
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await page.getByRole("button", { name: "트리", exact: true }).click();
  await page.getByRole("button", { name: "트리에 담기" }).click();
  await pickRegion(page, "마포", /서울 마포구/);

  await loseSession(page);
  await page.getByRole("button", { name: "다음" }).click(); // PATCH → 401 → 복구 → 같은 동작 다시
  await expect(page.getByText(reconnected)).toBeVisible();
  await expect(page.getByRole("button", { name: "봉인하기" })).toBeVisible();

  // 되돌아가 보면 새 초안에 값이 다 옮겨져 있어요
  await page.getByRole("button", { name: "뒤로" }).click(); // 위치
  await expect(page.getByRole("button", { name: /서울 마포구/ }).first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "뒤로" }).click(); // 오브제
  await expect(page.getByRole("button", { name: "트리", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "뒤로" }).click(); // 본문
  await expect(page.getByRole("textbox", { name: "커비에게 쓸 편지" })).toHaveValue("쿠키를 잃어도 남아야 해요");
});

test("4b. 복구는 최대 2회, 3번째는 복구하지 않고 에러 안내", async ({ page }) => {
  const body = await startWriting(page);
  await body.fill("세 번 잃어요");
  await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toBeVisible();
  await page.getByRole("button", { name: "다 썼어요" }).click(); // 저장할 게 없어서 요청 없이 넘어가요

  await loseSession(page);
  await page.getByRole("button", { name: "봉투에 담기" }).click(); // 1회차 복구 후 위치 단계로
  await expect(page.getByText(reconnected)).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible();

  await pickRegion(page, "마포", /서울 마포구/);
  await loseSession(page);
  await page.getByRole("button", { name: "다음" }).click(); // 2회차 복구 후 봉인 단계로
  await expect(page.getByRole("button", { name: "봉인하기" })).toBeVisible();

  await loseSession(page);
  await page.getByRole("button", { name: "봉인하기" }).click(); // 3회차: 복구하지 않고 에러
  await expect(page.getByText("봉인하지 못했어요. 다시 눌러 주세요")).toBeVisible();
  await expect(page.getByText(/한 번 더 눌러 주세요/)).toBeHidden();
  expect(await calls(page, /\/api\/sessions$/)).toBe(2);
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
  await page.goBack(); // 쓰던 단계 칸(본문 · 오브제 · 위치)을 건너뛰고 한 번에
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
  await expect(page.getByRole("button", { name: "봉인하기" })).toBeHidden();
  await expect(page.getByRole("button", { name: "다시 뽑기" })).toBeHidden();
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1);
  expect(await calls(page, /\/api\/letters\/\d+\/nickname/)).toBe(0);
});

test("5b. 위치 단계에서 새로고침하면 history 의 단계도 본문(compose)으로 맞춰져요", async ({ page }) => {
  const body = await startWriting(page);
  await body.fill("새로고침해도 이어 써요");
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await page.getByRole("button", { name: "봉투에 담기" }).click();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible(); // 위치 단계
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("location");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "커비에게 쓸 편지" })).toBeVisible();
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("compose");
});
