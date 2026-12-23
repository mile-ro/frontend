import { expect, test } from "@playwright/test";
import { envelope, sendLetter, startWriting, writeToSealStep } from "./flows";
import { url } from "./servers";

test.use({ baseURL: url("analytics") });

/** gtag 가 dataLayer 에 넣은 모든 항목(config · set · event)을 문자열로 */
const hits = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (window.dataLayer ?? []).map((x) => JSON.stringify(Array.from(x as ArrayLike<unknown>))));

test("GA 로 나가는 어떤 hit 에도 /m/<토큰> 이 없어요", async ({ page }) => {
  const token = "SECRETtoken0123456789";
  // 외부 gtag.js 는 빈 스크립트로 막고, gtag() 가 dataLayer 에 쌓은 값만 봐요
  await page.route("**/*.googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto(`/m/${token}`);
  // 관리 링크가 안 열려도(목업) 경로 변경이 끝날 때까지 기다려요
  await page.waitForFunction(() => (window.dataLayer ?? []).some((x) => (x as ArrayLike<unknown>)[1] === "page_view"));
  const all = await hits(page);
  expect(all.length).toBeGreaterThan(2);
  expect(all.join("\n")).not.toContain(token);
  expect(all.join("\n")).toContain("/m/[token]");
});

test("자동 page_view 끄기와 가린 주소는 \"js\" 보다 먼저 set 으로 들어가요", async ({ page }) => {
  // config 인자의 send_page_view:false 는 운영 GA 속성의 gtag.js 에서 안 먹어서, 첫 로드 page_view 에 /m/<토큰> 이 그대로 나갔어요.
  // 가짜 id 의 gtag.js 로는 그 동작이 재현되지 않아서, 순서와 값만 지켜요
  await page.route("**/*.googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/m/SECRETtoken0123456789?from=story");
  const first = await page.evaluate(() => (window.dataLayer ?? []).slice(0, 2).map((x) => Array.from(x as ArrayLike<unknown>)));
  expect(first[0][0]).toBe("set");
  expect(first[0][1]).toMatchObject({ send_page_view: false, page_location: expect.stringContaining("/m/[token]?from=story") });
  expect(first[1][0]).toBe("js");
});

test("유입 경로(?from=·utm)는 남기고 다른 쿼리는 버려요", async ({ page }) => {
  await page.route("**/*.googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/?from=story&utm_source=instagram&secret=abc#x");
  await page.waitForFunction(() => (window.dataLayer ?? []).some((x) => (x as ArrayLike<unknown>)[1] === "page_view"));
  const all = (await hits(page)).join("\n");
  expect(all).toContain("/?from=story&utm_source=instagram");
  expect(all).not.toContain("secret");
});

/** 이름이 name 인 이벤트의 파라미터 값들을 순서대로 */
const values = (page: import("@playwright/test").Page, name: string, key: string) =>
  page.evaluate(([n, k]) =>
    (window.dataLayer ?? [])
      .map((x) => Array.from(x as ArrayLike<unknown>))
      .filter((x) => x[0] === "event" && x[1] === n)
      .map((x) => (x[2] as Record<string, unknown>)[k]), [name, key]);

test("편지 쓰기: 누름 → 단계 → 전달이 한 번씩 순서대로 나가요", async ({ page }) => {
  test.slow();
  await page.route("**/*.googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await writeToSealStep(page);
  await page.goBack(); // 본문으로 돌아갔다가 다시 전달로: 다시 세지 않아요
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await envelope(page).click(); // 짧게 누르면 전달되지 않아요
  await expect.poll(() => values(page, "letter_seal_action", "action")).toEqual(["early_release"]);
  await sendLetter(page);
  await expect.poll(() => values(page, "letter_sent", "seal_result")).toEqual(["accepted"]);
  expect(await values(page, "visit_map", "write_available")).toEqual([true]);
  expect(await values(page, "letter_write_tap", "me_state")).toEqual(["has_map"]);
  expect(await values(page, "letter_step", "step")).toEqual(["object", "nickname", "location", "compose", "seal"]);
  expect(await values(page, "letter_object_action", "action")).toEqual(["continue"]);
  expect(await values(page, "letter_seal_action", "action")).toEqual(["early_release", "submit"]);
});

test("본문에서 새로고침하면 letter_step 은 object 없이 compose 만 나가요", async ({ page }) => {
  await page.route("**/*.googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await startWriting(page);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "커비에게 쓸 편지" })).toBeVisible();
  await expect.poll(() => values(page, "letter_step", "step")).toEqual(["compose"]);
});
