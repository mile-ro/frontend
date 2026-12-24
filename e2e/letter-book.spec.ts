import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { calls, expect, failNext, test } from "./fixtures";
import { closingMilo, openLetters, passClosingMilo, readToLast } from "./flows";
import { OWNER_MAP_ID, url } from "./servers";

test.use({ baseURL: url("afterOpen") });

const OPEN = /\/api\/letters\/\d+\/open/;
const saveAll = (page: Page) => page.getByRole("button", { name: "편지 10통 모두 파일로 저장" });

/** 편지 모아 보기로 바로 가서 요정 그림이 다 그려질 때까지(전체 저장이 켜질 때까지) */
async function openBook(page: Page) {
  await page.addInitScript((id) => localStorage.setItem(`milero.seen.c07.${id}`, "1"), OWNER_MAP_ID); // 마무리 인사까지 본 사람
  await page.goto("/map/letters");
  await expect(saveAll(page)).toBeEnabled({ timeout: 40_000 });
}

test("20a. 다 읽은 뒤 「편지 모아 보고 저장하기」로 가서, 요정을 누르면 한 통씩 펼쳐져요", async ({ page }) => {
  test.slow(); // 3D 섬에서 열 통을 다 읽어요
  await readToLast(page, await openLetters(page));
  await page.getByRole("button", { name: "다 읽었어요" }).click();
  await passClosingMilo(page);
  await closingMilo(page).getByRole("button", { name: "편지 모아 보고 저장하기" }).click();
  await expect(page).toHaveURL(/\/map\/letters$/);

  const kirby = page.getByRole("button", { name: /^커비/ }), potato = page.getByRole("button", { name: /^감자/ });
  await kirby.click();
  await expect(page.getByText("From. 커비")).toBeVisible();
  await potato.click(); // 다른 요정을 누르면 앞 편지는 접혀요
  await expect(page.getByText("From. 감자")).toBeVisible();
  await expect(page.getByText("From. 커비")).toHaveCount(0);
  await potato.click();
  await expect(page.getByText("From. 감자")).toHaveCount(0);
});

test("20b. 전체 저장: 편지 글은 글자로만 들어가고, 바깥 주소 없이 열려요 @webkit", async ({ page, context }) => {
  await page.addInitScript(() => {
    const text = Response.prototype.text;
    Response.prototype.text = async function (this: Response) {
      return (await text.call(this)).replace("제주에서 보내!", "<script>document.title='뚫림'</script><b>제주</b>");
    };
  });
  await openBook(page);
  expect(await calls(page, OPEN)).toBe(0); // 들어온 것만으로는 편지를 열지 않아요
  // 아이폰 엔진은 공유창으로 저장해서, 공유한 파일을 가로채요
  await page.evaluate(() => {
    const w = window as unknown as { __shared?: Promise<string> };
    navigator.canShare = () => true;
    navigator.share = async (d) => { w.__shared = d!.files![0].text(); };
  });
  const isIos = await page.evaluate(() => /iPhone/.test(navigator.userAgent));
  const download = isIos ? null : page.waitForEvent("download");
  const saved = expect(page.getByText("저장했어요")).toBeVisible(); // 토스트는 금방 사라져서, 파일을 읽기 전부터 기다려요
  await saveAll(page).click();
  const html = download
    ? readFileSync(await (await download).path(), "utf8")
    : await (await page.waitForFunction(() => (window as unknown as { __shared?: Promise<string> }).__shared)).jsonValue() as string;
  await saved;

  const file = await context.newPage();
  const outside: string[] = [];
  file.on("request", (r) => { if (/^https?:/.test(r.url())) outside.push(r.url()); });
  await file.setContent(html);
  await expect(file.locator("details")).toHaveCount(10);
  await file.locator("summary", { hasText: "감자" }).click();
  await expect(file.locator("details[open] .body")).toContainText("<script>document.title='뚫림'</script><b>제주</b>");
  expect(await file.title()).toBe("혜지의 2026 크리스마스 마일섬");
  expect(outside).toEqual([]);
});

test("20c. 한 통이 끝내 안 열리면 그 편지만 빼고 저장하고, 빠진 수를 알려요", async ({ page }) => {
  await openBook(page);
  await failNext(page, /\/api\/letters\/101\/open/, 2); // 처음 · 다시 한 번 모두 실패
  const download = page.waitForEvent("download");
  await saveAll(page).click();
  const html = readFileSync(await (await download).path(), "utf8");
  expect(html.match(/<details/g)).toHaveLength(9);
  await expect(page.getByText("저장했어요. 편지 1통은 담지 못했어요")).toBeVisible();
});

test("20d. 이 편지 사진으로 저장: 폭 1080 그림 한 장으로 받아요", async ({ page }) => {
  await openBook(page);
  await page.getByRole("button", { name: /^커비/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "이 편지 사진으로 저장" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("마일로-편지-커비.png");
  expect(readFileSync(await file.path()).readUInt32BE(16)).toBe(1080); // png 머리말의 폭
});

test("20e. 저장이 막힌 인앱: 그림은 캡처 화면, 파일은 다른 브라우저 안내 @inapp", async ({ page }, info) => {
  test.skip(info.project.name !== "instagram", "인스타 인앱에서만");
  await page.addInitScript(() => { navigator.canShare = () => false; });
  await openBook(page);
  await page.getByRole("button", { name: /^커비/ }).click();
  await page.getByRole("button", { name: "이 편지 사진으로 저장" }).click();
  await page.getByRole("dialog", { name: "캡처용 스토리 카드" }).click(); // 누르면 닫혀요
  await saveAll(page).click();
  await expect(page.getByRole("alertdialog")).toContainText("다시 눌러 들어온 뒤"); // 관리 링크 없이 들어와서 넘길 링크가 없어요
});

test("20f. 다 읽기 전에 주소로 들어오면 편지를 열지 않고 개봉 화면으로 가요", async ({ page }) => {
  await page.goto("/map/letters");
  await expect(page).toHaveURL(/\/map\/open$/, { timeout: 40_000 });
  await expect(page.getByRole("button", { name: "편지 열기" })).toBeVisible({ timeout: 40_000 });
  expect(await calls(page, OPEN)).toBe(0);
});

test("20g. 전체 저장 버튼은 내리지 않아도 보이고, 요정을 그리는 동안은 이유를 알려요", async ({ page }) => {
  await page.addInitScript((id) => localStorage.setItem(`milero.seen.c07.${id}`, "1"), OWNER_MAP_ID);
  await page.goto("/map/letters");
  await expect(page.getByRole("button", { name: "요정을 그리고 있어요" })).toBeDisabled();
  await expect(saveAll(page)).toBeEnabled({ timeout: 40_000 });
  await expect(saveAll(page)).toBeInViewport({ ratio: 1 });
  await page.getByText("인터넷 없이도 열어 볼 수 있어요").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const [bar, note] = await Promise.all([saveAll(page).boundingBox(), page.getByText("인터넷 없이도 열어 볼 수 있어요").boundingBox()]);
  expect(note!.y + note!.height).toBeLessThanOrEqual(bar!.y); // 맨 끝 글이 버튼에 가리지 않아요
});

test("20h. 저장하다 세션이 끊기면 나머지 편지는 더 받지 않아요", async ({ page }) => {
  await openBook(page);
  await page.evaluate(() => (window as unknown as { mockLoseSession: () => void }).mockLoseSession());
  await saveAll(page).click();
  await expect(page).not.toHaveURL(/letters$/);
  expect(await calls(page, OPEN)).toBeLessThanOrEqual(3); // 한 번에 셋씩 받아요
});

/** 관리 링크로 들어와 전체 저장을 눌러 막힌 안내까지. 바깥 앱으로 나가는 주소는 막고 적어 둬요 */
async function blockedFromLink(page: Page) {
  await page.addInitScript((id) => {
    localStorage.setItem(`milero.seen.c07.${id}`, "1");
    navigator.canShare = () => false;
    const w = window as unknown as { __out: string[]; navigation: EventTarget };
    w.__out = [];
    w.navigation.addEventListener("navigate", (e) => {
      const to = (e as Event & { destination: { url: string } }).destination.url;
      if (!/^https?:/.test(to)) { e.preventDefault(); w.__out.push(to); }
    });
  }, OWNER_MAP_ID);
  await page.goto(`/m/${TOKEN}?to=letters`);
  await expect(page).toHaveURL(/\/map\/letters$/); // 편지 모아 보기로 바로 가고, 주소에 토큰이 남지 않아요
  await expect(saveAll(page)).toBeEnabled({ timeout: 40_000 });
  await saveAll(page).click();
  return page.getByRole("alertdialog");
}
const out = (page: Page) => page.evaluate(() => (window as unknown as { __out: string[] }).__out);
const TOKEN = "mock-manage-token";

test("20i. 저장이 막힌 안드로이드 인스타: 관리 링크 그대로 기본 브라우저로 넘겨요 @inapp", async ({ page }, info) => {
  test.skip(info.project.name !== "instagram", "인스타 인앱에서만");
  const dialog = await blockedFromLink(page);
  await dialog.getByRole("button", { name: "다른 브라우저에서 열기" }).click();
  await expect.poll(() => out(page)).toEqual([expect.stringMatching(new RegExp(`^intent://localhost:\\d+/m/${TOKEN}\\?to=letters#Intent;scheme=http;`))]);
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toContain(TOKEN);
});

for (const [name, userAgent] of [
  ["안드로이드", "Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36;KAKAOTALK 2410800"],
  ["아이폰", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.0.0"],
]) {
  test.describe(`카톡 ${name}`, () => {
    test.use({ userAgent });
    test("20j. 다른 브라우저로 넘기고, 안 열리면 링크를 복사해요. 복사도 막히면 링크 칸을 보여 줘요", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const dialog = await blockedFromLink(page);
      await dialog.getByRole("button", { name: "다른 브라우저에서 열기" }).click();
      const link = `${new URL(page.url()).origin}/m/${TOKEN}`;
      await expect.poll(() => out(page)).toEqual([`kakaotalk://web/openExternal?url=${encodeURIComponent(`${link}?to=letters`)}`]);
      await dialog.getByRole("button", { name: "관리 링크 복사하기" }).click();
      await expect(dialog).toContainText("관리 링크를 복사했어요");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
      await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("막힘")); document.execCommand = () => false; });
      await dialog.getByRole("button", { name: "다시 복사하기" }).click();
      await expect(dialog).toContainText("길게 눌러 복사");
      const [frame, field] = await Promise.all([dialog.boundingBox(), dialog.getByText("/m/").boundingBox()]);
      expect(field!.x).toBeGreaterThan(frame!.x); // 긴 링크가 창 밖으로 나가지 않아요
      expect(field!.x + field!.width).toBeLessThan(frame!.x + frame!.width);
      await dialog.getByRole("button", { name: "닫기" }).click();
      await expect(dialog).toHaveCount(0);
    });
  });
}
