import { calls, expect, loseSession, test } from "./fixtures";
import { envelope, openNicknameStep, openObjectStep, openWrite, pickRegion, sendLetter, startWriting, writeToSealStep } from "./flows";
import { FRIEND_MAP_ID, url } from "./servers";

test.use({ baseURL: url("default") });

const reconnected = /이어 쓸 수 있게 다시 연결했어요/;

test("4a. 방문자 쿠키 소실: 새 초안으로 복구되고 마일로 옷 · 닉네임 · 본문 · 지역이 유지돼요", async ({ page }) => {
  await openWrite(page);
  await page.getByRole("radio", { name: "눈사람", exact: true }).click();
  await page.getByRole("button", { name: "눈사람 요정에게 보내기" }).click();
  const name = page.getByRole("textbox", { name: "이름" });
  await name.fill("루돌프");
  await page.getByRole("button", { name: "다음" }).click();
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
  await expect(envelope(page)).toBeVisible();
  await expect(page.getByText("루돌프", { exact: true })).toBeVisible(); // 머리 위 이름표

  // 되돌아가 보면 새 초안에 값이 다 옮겨져 있어요
  await page.getByRole("button", { name: "뒤로" }).click(); // 편지 쓰기
  await expect(page.getByRole("textbox", { name: "커비에게 쓸 편지" })).toHaveValue("쿠키를 잃어도 남아야 해요");
  await page.getByRole("button", { name: "뒤로" }).click(); // 위치
  await expect(page.getByRole("button", { name: /서울 마포구/ }).first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "뒤로" }).click(); // 닉네임
  await expect(page.getByRole("textbox", { name: "이름" })).toHaveValue("루돌프");
  await page.getByRole("button", { name: "뒤로" }).click(); // 마일로 고르기
  await expect(page.getByRole("radio", { name: "눈사람", exact: true })).toHaveAttribute("aria-checked", "true");
});

test("위치: 긴 검색 결과는 카드 안에서만 스크롤되고 「다음」은 늘 화면 아래, 핀 이름표는 목록을 가리지 않아요", async ({ page }) => {
  await openNicknameStep(page);
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("searchbox", { name: "동네, 구 이름" }).fill("전남");
  await expect(page.getByRole("button", { name: /전남 목포시/ })).toBeVisible();
  const view = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(view.height); // 페이지는 안 늘어나요
  const next = page.getByRole("button", { name: "다음" });
  expect((await next.boundingBox())!.y + (await next.boundingBox())!.height).toBeLessThanOrEqual(view.height);
  const rows = page.getByRole("listitem");
  const last = rows.last();
  await expect(last).not.toBeInViewport(); // 넘치는 줄은 카드 아래로 숨어 있다가
  await last.scrollIntoViewIfNeeded(); // 목록 안에서 스크롤
  await last.locator("button").click();
  await expect(page.getByRole("button", { name: /에서 보내기$/ })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // 이름표는 카드 뒤에 있어요: 카드 한가운데를 가리키면 이름표가 아니라 카드가 잡혀요
  const card = (await page.locator('[data-theme="light"]').first().boundingBox())!;
  expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('[data-theme="light"]')), [card.x + card.width / 2, card.y + 40])).toBe(true);
});

test("위치: 키보드가 올라오면 카드가 제목 밑 · 키보드 위에 뜨고(검색창 → 현재 위치 → 목록) 「다음」은 숨었다가, 내려가면 돌아와요", async ({ page }) => {
  await openNicknameStep(page);
  await page.getByRole("button", { name: "다음" }).click();
  const view = page.viewportSize()!;
  await page.getByRole("searchbox", { name: "동네, 구 이름" }).fill("전남");
  await page.setViewportSize({ width: view.width, height: view.height - 330 }); // 안드로이드 · 인앱: 키보드만큼 화면이 줄어요
  await expect(page.getByRole("button", { name: "다음" })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("heading", { name: "어디에서 보낼까요?" })).toBeInViewport(); // 뒤 화면은 그대로
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const first = page.getByRole("button", { name: /전남 목포시/ });
  await expect(first).toBeInViewport({ ratio: 1 });
  await first.click(); // 누르는 순간 포커스가 빠져도 화면이 튀지 않아 그대로 골라져요
  await page.setViewportSize(view); // 키보드가 내려가요
  await expect(page.getByRole("button", { name: "목포시에서 보내기" })).toBeInViewport();
});

test("4b. 복구는 최대 2회, 3번째는 복구하지 않고 에러 안내", async ({ page }) => {
  const name = await openNicknameStep(page);
  await name.fill("세번잃는산타");

  await loseSession(page);
  await page.getByRole("button", { name: "다음" }).click(); // 1회차 복구 후 위치 단계로
  await expect(page.getByText(reconnected)).toBeVisible();

  await pickRegion(page, "마포", /서울 마포구/);
  await loseSession(page);
  await page.getByRole("button", { name: "마포구에서 보내기" }).click(); // 2회차 복구 후 편지 쓰기로
  const body = page.getByRole("textbox", { name: "커비에게 쓸 편지" });
  await body.fill("세 번 잃어요");
  await expect(page.getByRole("status").filter({ hasText: "저장됨" })).toBeVisible();
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await expect(envelope(page)).toBeVisible();

  await loseSession(page);
  await sendLetter(page); // 3회차: 복구하지 않고 에러
  await expect(page.getByText("전달하지 못했어요. 봉투를 다시 눌러 주세요")).toBeVisible();
  await expect(page.getByText(/한 번 더 눌러 주세요/)).toBeHidden();
  expect(await calls(page, /\/api\/sessions$/)).toBe(2);
});

test("닉네임: 이름표를 눌러 고친 이름이 저장되고, 🎲 로 새 이름을 받아요. 고른 옷의 편지지가 나와요", async ({ page }) => {
  await openWrite(page);
  await page.getByRole("radio", { name: "루돌프", exact: true }).click();
  await page.getByRole("button", { name: "루돌프 요정에게 보내기" }).click();
  const name = page.getByRole("textbox", { name: "이름" });
  await expect(name).not.toHaveValue("");
  const first = await name.inputValue();
  await page.getByRole("button", { name: "랜덤 뽑기" }).click();
  await expect(name).not.toHaveValue(first);
  expect(await calls(page, /\/api\/letters\/\d+\/nickname$/)).toBe(1);
  await name.fill("");
  await expect(page.getByRole("button", { name: "다음" })).toBeDisabled(); // 비었으면 aria-disabled (누르면 토스트)
  await name.click(); // 이름표를 누르면 바로 고쳐요
  await page.keyboard.type("눈사람");
  await expect(page.getByText("커비에게 “From. 눈사람”로 보여요")).toBeVisible();
  await name.press("Enter"); // Enter 로도 다음
  await pickRegion(page, "마포", /서울 마포구/);
  await expect(page.getByText("서울 마포구", { exact: true }).first()).toBeVisible(); // 핀 위 이름표
  await page.getByRole("button", { name: "마포구에서 보내기" }).click();
  // 고른 옷의 편지지가 나와요 (루돌프 → 루돌프 편지지)
  await expect(page.locator('article[data-paper="MILO_REINDEER"]')).toBeVisible();
  // 편지지 글씨도 앱 글씨(도스이야기) 16/28
  const body = page.getByRole("textbox", { name: "커비에게 쓸 편지" });
  const uiFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(await body.evaluate((el) => [getComputedStyle(el).fontFamily, getComputedStyle(el).fontSize, getComputedStyle(el).lineHeight])).toEqual([uiFont, "16px", "28px"]);
  await expect(page.getByText("From. 눈사람")).toBeVisible();
  const stamp = page.locator("article header p", { hasText: "서울 마포구" }); // 출발 지역 소인
  await expect(stamp).toContainText("보낸 곳");
  await expect(stamp.locator("svg")).toHaveCount(0); // 위치 아이콘은 뺐어요
});

test("전달: 봉투를 꾹 누르면 전달되고, 짧게 누르면 그대로예요. 완료 화면은 친구 마일섬 지도 + 시트", async ({ page }) => {
  await writeToSealStep(page);
  await expect(page.getByRole("heading", { name: "전달할까요?" })).toBeVisible();
  await expect(page.getByText("한 번 전달하면 고칠 수 없어요")).toBeVisible();
  const box = (await envelope(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); // 짧게 눌렀다 떼면 아무 일 없어요
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(0);
  await page.mouse.down(); // 꾹
  await page.waitForTimeout(900);
  await page.mouse.up();
  await expect(page.getByText(/커비의 마일섬에\s*내 요정이 떴어요/)).toBeVisible();
  await expect(page.getByText("12월 25일 0시에 열려요!")).toBeVisible();
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1);
  await page.getByRole("button", { name: "1:1 거리편지 보내기" }).click();
  const dialog = page.getByRole("alertdialog", { name: "크리스마스 시즌 이후에 열려요" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("img")).toHaveCount(0); // 마일로 사진은 뺐어요
});

test("전달: 봉투를 위로 쓸어 올려도 전달돼요", async ({ page }) => {
  await writeToSealStep(page);
  const box = (await envelope(page).boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 40, { steps: 4 });
  await page.mouse.move(x, y - 120, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText(/내 요정이 떴어요/)).toBeVisible();
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1);
});

test("전달: 봉투가 날아가는 동안 뒤로 가기를 해도 멈추지 않고 전송 완료로 넘어가요", async ({ page }) => {
  await writeToSealStep(page);
  await page.locator("[data-ready]").waitFor({ timeout: 30_000 }).catch(() => {}); // 3D 가 떠야 봉투가 날아가요
  await sendLetter(page);
  await page.goBack(); // 요청이 끝나기 전(목업 250ms) 휴대폰 뒤로 가기
  await expect(page.getByText(/내 요정이 떴어요/)).toBeVisible({ timeout: 10_000 });
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1);
});

test("4c. 전달 단계에서 쿠키 소실: 자동 재전송 없이 「한 번 더 눌러 주세요」", async ({ page }) => {
  await writeToSealStep(page);
  await loseSession(page);
  await sendLetter(page);
  await expect(page.getByText(/한 번 더 눌러 주세요/)).toBeVisible();
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1); // 실패한 그 한 번뿐. 복구 뒤에 알아서 다시 보내지 않아요
  await expect(page.getByText(/내 요정이 떴어요/)).toBeHidden();
  await sendLetter(page); // 사용자가 직접 다시
  await expect(page.getByText(/내 요정이 떴어요/)).toBeVisible();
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

test("5. 전달 후: 뒤로 한 번이면 C01 로 나가고, 전달 · 위치 단계로 안 돌아오고 재전송 · 닉네임 재뽑기가 없어요", async ({ page }) => {
  await writeToSealStep(page);
  await sendLetter(page);
  await expect(page.getByText(/내 요정이 떴어요/)).toBeVisible();
  await page.goBack(); // 쓰던 단계 칸(오브제 · 닉네임 · 위치 · 본문)을 건너뛰고 한 번에
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
  await expect(envelope(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "랜덤 뽑기" })).toBeHidden();
  expect(await calls(page, /\/api\/letters\/\d+\/seal/)).toBe(1);
  expect(await calls(page, /\/api\/letters\/\d+\/nickname/)).toBe(0);
});

test("5b. 위치 단계에서 새로고침하면 그 단계로 다시 열리고, 뒤로 가면 닉네임 단계예요", async ({ page }) => {
  await openNicknameStep(page);
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible(); // 위치 단계
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("location");
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "동네, 구 이름" })).toBeVisible(); // 처음으로 돌아가지 않아요
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("location");
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "이름" })).toBeVisible(); // 닉네임 단계
  expect(await page.evaluate(() => history.state?.writeStep)).toBe("nickname");
  await page.goBack();
  await expect(page.getByRole("button", { name: "마일로 요정에게 보내기" })).toBeVisible(); // 마일로 고르기
});

test("5c. 이미 편지를 보낸 섬에 다시 쓰러 오면 이미 보냈다고 알리고 섬으로 보내요", async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __mockWrote: boolean }).__mockWrote = true; });
  await page.goto(`/c/${FRIEND_MAP_ID}/write`);
  await expect(page.getByRole("dialog", { name: /이미 편지를 보냈어요/ })).toBeInViewport({ ratio: 0.9 }); // 화면 밖에 그려진 적이 있어서 보이는 자리인지까지 봐요
  await expect(page.getByText("편지지를 불러오지 못했어요")).toHaveCount(0);
  await page.getByRole("button", { name: "섬 둘러보기" }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
});

test("5d. 쓰는 사이 다른 창에서 먼저 보냈으면 전달할 때 이미 보냈다고 알려요", async ({ page }) => {
  await writeToSealStep(page);
  await page.evaluate(() => { (window as unknown as { __mockWrote: boolean }).__mockWrote = true; });
  await sendLetter(page);
  await expect(page.getByRole("dialog", { name: /이미 편지를 보냈어요/ })).toBeInViewport({ ratio: 0.9 }); // 화면 밖에 그려진 적이 있어서 보이는 자리인지까지 봐요
  await page.getByRole("button", { name: "섬 둘러보기" }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
});

test("5e. 「이미 보냈어요」를 닫고 새로고침 없이 다시 「편지 쓰기」를 눌러도 또 알려요. 내 마일섬에 갔다가 뒤로 가면 친구 마일섬이에요", async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __mockWrote: boolean }).__mockWrote = true; });
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  const sheet = page.getByRole("dialog", { name: /이미 편지를 보냈어요/ });
  const friendMap = new RegExp(`/c/${FRIEND_MAP_ID}$`);
  for (const next of ["섬 둘러보기", "섬 둘러보기", "내 마일섬 보기"]) {
    await page.getByRole("button", { name: "편지 쓰기" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "편지 쓰기" }).click();
    await expect(sheet).toBeInViewport({ ratio: 0.9 });
    await sheet.getByRole("button", { name: next }).click();
    await expect(page).toHaveURL(next === "내 마일섬 보기" ? /\/map$/ : friendMap);
  }
  await page.goBack();
  await expect(page).toHaveURL(friendMap);
});

test("모션 줄이기 · 3D 없음에서도 끝까지 보내져요", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", baseURL: url("default") });
  await context.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error WebGL 을 못 쓰는 브라우저 흉내
    HTMLCanvasElement.prototype.getContext = function (type: string, ...rest) { return /webgl/.test(type) ? null : orig.call(this, type, ...rest); };
  });
  const page = await context.newPage();
  await openObjectStep(page);
  await expect(page.locator("[data-shot] img").first()).toBeVisible(); // 2D 그림
  await page.getByRole("button", { name: "마일로 요정에게 보내기" }).click();
  await page.getByRole("button", { name: "다음" }).click();
  await pickRegion(page, "마포", /서울 마포구/);
  await page.getByRole("button", { name: "마포구에서 보내기" }).click();
  await page.getByRole("textbox", { name: "커비에게 쓸 편지" }).fill("3D 없이도");
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await sendLetter(page);
  await expect(page.getByText(/내 요정이 떴어요/)).toBeVisible();
  await context.close();
});

test("내 마일섬이 있는 브라우저: 「편지 쓰기」 전에 묻고, 「내 마일섬 보기」는 /map · 「편지 쓰기」는 쓰기 화면으로 가요", async ({ page }) => {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  const dialog = page.getByRole("alertdialog", { name: "혜지님, 이미 마일섬이 있어요!" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("커비님에게 편지를 쓸까요");
  await dialog.getByRole("button", { name: "내 마일섬 보기" }).click();
  await expect(page).toHaveURL(/\/map$/);

  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "편지 쓰기" }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}/write$`));
});

test("내 마일섬이 있는 브라우저: 「나도 받아 보기」는 새로 만들지 않고 내 마일섬으로 가요", async ({ page }) => {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "나도 받아 보기" }).click();
  await expect(page).toHaveURL(/\/map$/);
});

test("내 마일섬이 있는 브라우저: 「내 마일섬 보기」로 /map 에 간 뒤 뒤로 가기 한 번이면 친구 마일섬으로 돌아와요", async ({ page }) => {
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "내 마일섬 보기" }).click();
  await expect(page).toHaveURL(/\/map$/);
  await page.goBack(); // 모달이 쌓아 둔 기록 칸이 남아 있으면 /map 에 그대로 머물러요
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
  await expect(page.getByRole("alertdialog")).toBeHidden(); // 모달 없는 빈 칸이 아니라 섬이 보여요
});

/** /api/me 응답을 테스트가 풀어 줄 때까지 잡아 둬요 (시간으로 맞추면 느린 환경에서 어긋나요) */
const holdMe = (page: import("@playwright/test").Page) =>
  page.addInitScript(() => {
    const g = globalThis as { __mockMeGate?: Promise<void>; __releaseMe?: () => void };
    g.__mockMeGate = new Promise<void>((done) => { g.__releaseMe = done; });
  });
const releaseMe = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (globalThis as { __releaseMe?: () => void }).__releaseMe?.());

test("내 마일섬이 있는 브라우저: 내 상태(/api/me)가 아직 안 왔을 때 눌러도 기다렸다가 모달을 띄워요", async ({ page }) => {
  await holdMe(page);
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click(); // 섬은 떴지만 me 는 아직
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`)); // 기다리는 중에는 넘어가지 않아요
  await releaseMe(page);
  await expect(page.getByRole("alertdialog", { name: "혜지님, 이미 마일섬이 있어요!" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}$`));
});

test("내 마일섬이 있는 브라우저: 내 상태가 끝까지 안 와도 멈추지 않고 모달 없이 쓰기 화면으로 가요", async ({ page }) => {
  await holdMe(page); // 끝까지 풀지 않아요: 기다리기(2초) 뒤 세션 시작 → me 다시 받기(2초 상한)를 지나서도 이동해야 해요
  await page.goto(`/c/${FRIEND_MAP_ID}`);
  await page.getByRole("button", { name: "편지 쓰기" }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${FRIEND_MAP_ID}/write$`), { timeout: 20_000 });
  await expect(page.getByRole("alertdialog")).toBeHidden();
});
