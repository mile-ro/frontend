import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createMap } from "./flows";
import { FRIEND_MAP_ID, url } from "./servers";

const OPEN_ERR = "열 수 없는 링크예요. 가장 최근에 받은 링크인지 확인해 주세요";
const TOKEN = "mock-manage-token"; // no-session 서버의 유효한 토큰
const bad43 = "A".repeat(43);

test.describe("8. 관리 링크 붙여넣기 파서 (C09)", () => {
  test.use({ baseURL: url("noSession") });

  const paste = async (page: import("@playwright/test").Page, text: string) => {
    await page.goto("/map");
    await page.getByRole("textbox", { name: "관리 링크" }).fill(text);
    await page.getByRole("button", { name: "열기" }).click();
  };

  for (const [label, text] of [
    ["전체 링크", `https://milero.kr/m/${TOKEN}`],
    ["끝에 마침표", `https://milero.kr/m/${TOKEN}.`],
    ["한글이 붙은 문장", `관리 링크는 https://milero.kr/m/${TOKEN}입니다. 감사합니다`],
    ["토큰만", TOKEN],
  ] as const) {
    test(`8. ${label} → 열려요`, async ({ page }) => {
      await paste(page, text);
      await expect(page.getByText("내 마일섬을 찾았어요")).toBeVisible();
      await expect(page).toHaveURL(/\/map$/);
    });
  }

  test("8. 43자 형식이지만 틀린 토큰 → 서버 거절 안내", async ({ page }) => {
    await paste(page, `https://milero.kr/m/${bad43}`);
    await expect(page.locator("#manage-link-form").getByRole("alert")).toHaveText(OPEN_ERR);
  });

  test("8. 공유 링크(/c/…) → 전용 안내", async ({ page }) => {
    await paste(page, `https://milero.kr/c/${FRIEND_MAP_ID}`);
    await expect(page.locator("#manage-link-form").getByRole("alert")).toHaveText(/친구에게 보내는 공유 링크예요/);
  });

  test("8. 잘못된 % 입력 → 예외 없이 형식 안내", async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", (e) => errors.push(e));
    await paste(page, "https://milero.kr/m/%E0%A4%A");
    await expect(page.locator("#manage-link-form").getByRole("alert")).toHaveText(/관리 링크가 아닌 것 같아요/);
    await page.getByRole("textbox", { name: "관리 링크" }).fill("%");
    await page.getByRole("button", { name: "열기" }).click();
    await expect(page.locator("#manage-link-form").getByRole("alert")).toHaveText(/관리 링크가 아닌 것 같아요/);
    expect(errors).toEqual([]);
  });

  test("8. 빈 값 → 안내", async ({ page }) => {
    await paste(page, "  ");
    await expect(page.locator("#manage-link-form").getByRole("alert")).toHaveText("관리 링크를 붙여넣어 주세요");
  });
});

test.describe("9. 마일로 안내(온보딩) → 관리 링크 카드", () => {
  test.use({ baseURL: url("newUser") });

  /** 만든 직후 안내에서 건너뛰어 관리 링크 카드까지 */
  async function toKeyCard(page: Page) {
    await createMap(page);
    const tour = page.getByRole("dialog", { name: "마일섬 안내" });
    await tour.getByRole("button", { name: "건너뛰기" }).click();
    await expect(tour).toHaveAttribute("data-step", "key");
    return tour;
  }
  /** 저장한 뒤에만 나오는 아래 버튼. 같은 이름의 어두운 막은 카드에서 못 눌러요 */
  const next = (tour: Locator) => tour.getByRole("button", { name: "다음", exact: true, disabled: false });

  test("차례로 눌러 안내를 보고, 링크를 저장해야 「다음」이 나오고, 끝나면 편지 받기 화면이 열려요", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await createMap(page);
    const tour = page.getByRole("dialog", { name: "마일섬 안내" });
    for (const id of ["island", "elves", "countdown", "milestone"]) {
      await expect(tour).toHaveAttribute("data-step", id);
      await expect(tour.getByText("눌러서 계속")).toHaveAttribute("data-show", ""); // 말이 다 나온 뒤
      await tour.locator("p[aria-live]").click(); // 말풍선 아무 데나. 「눌러서 계속」은 계속 움직여서 못 눌러요
    }
    await expect(tour).toHaveAttribute("data-step", "key");
    await expect(next(tour)).toHaveCount(0);
    await expect(tour.getByRole("button", { name: "관리 링크 복사" })).toHaveCount(0); // 링크 칸은 숨기고 카톡으로만 보내요
    await tour.getByRole("button", { name: "카톡 「나와의 채팅」에 보내기" }).click(); // 카카오 키가 없는 환경 = 복사로 대신해요
    await expect(tour.getByRole("status")).toContainText("링크를 복사했어요");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/m\/mock-manage-token$/);
    await next(tour).click();
    await tour.getByRole("button", { name: "편지 받기" }).click();
    await expect(page.getByRole("heading", { name: "친구들에게 편지 받기" })).toBeVisible();
    await expect(page).toHaveURL(/\/map$/);
  });

  test("저장 전에는 Esc · 바깥 누르기로 안 닫히고, 뒤로 가면 앞 안내로 돌아가요 @inapp", async ({ page }) => {
    const tour = await toKeyCard(page);
    await page.keyboard.press("Escape");
    await page.mouse.click(195, 8); // 카드 바깥
    await expect(tour).toHaveAttribute("data-step", "key");
    await expect(next(tour)).toHaveCount(0);
    await page.goBack();
    await expect(tour).toHaveAttribute("data-step", "milestone");
  });

  test("카톡을 못 열면 링크를 복사하고 카드는 그대로 둬요 @inapp", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const tour = await toKeyCard(page);
    await tour.getByRole("button", { name: "카톡 「나와의 채팅」에 보내기" }).click(); // 카카오 키가 없는 환경 = 열 수 없음
    await expect(tour.getByRole("status")).toContainText("복사했어요");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/m\/mock-manage-token$/);
    await expect(next(tour)).toBeVisible(); // 이제 넘어갈 수 있어요
  });

  test("새로고침하면 안내 · 카드가 다시 뜨지 않아요(원본은 메모리에만)", async ({ page }) => {
    await createMap(page);
    await expect(page.getByRole("dialog", { name: "마일섬 안내" })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/map$/);
    // 목업은 새로고침하면 상태가 처음으로 돌아가요(new-user = 마일섬 없음). 여기서는 안내가 다시 안 뜨는 것만 봐요 (토스트는 10번)
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("10. ?new=1 원본 유실", () => {
  test.use({ baseURL: url("default") });

  test("원본이 없으면 /map 으로 가고 「새로 받아 두세요」 토스트 1회", async ({ page }) => {
    await page.goto("/map?new=1");
    await expect(page).toHaveURL(/\/map$/);
    const toast = page.getByText("관리 링크를 새로 받아 두세요. 메뉴에서 받을 수 있어요");
    await expect(toast).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(toast).toBeHidden({ timeout: 6_000 }); // 사라진 뒤 다시 안 떠요
    await page.waitForTimeout(1_000);
    await expect(toast).toBeHidden();
  });
});

test.describe("11. 복구 토스트 (12/25 이후)", () => {
  test.use({ baseURL: url("afterOpen") });

  test("/m/<token> → /map/open?recovered=1 → 토스트 뒤 ?recovered 제거", async ({ page }) => {
    const seen: string[] = [];
    page.on("framenavigated", (f) => f === page.mainFrame() && seen.push(f.url()));
    await page.goto(`/m/${TOKEN}`);
    await expect(page.getByText("내 마일섬을 찾았어요")).toBeVisible();
    await expect(page).toHaveURL(/\/map\/open$/);
    expect(seen.some((u) => u.includes("/map/open?recovered=1"))).toBe(true);
    await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible();
  });
});
