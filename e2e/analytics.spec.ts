import { expect, test } from "@playwright/test";
import { url } from "./servers";

test.use({ baseURL: url("analytics") });

/** gtag 가 dataLayer 에 넣은 모든 항목(config · set · event)을 문자열로 */
const hits = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (window.dataLayer ?? []).map((x) => JSON.stringify(Array.from(x as ArrayLike<unknown>))));

test("GA 로 나가는 어떤 hit 에도 /m/<토큰> 이 없어요", async ({ page }) => {
  const token = "SECRETtoken0123456789";
  // 외부 gtag.js 는 빈 스크립트로 막고, gtag() 가 dataLayer 에 쌓은 값만 봐요
  await page.route("**/googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto(`/m/${token}`);
  // 관리 링크가 안 열려도(목업) 경로 변경이 끝날 때까지 기다려요
  await page.waitForFunction(() => (window.dataLayer ?? []).some((x) => (x as ArrayLike<unknown>)[1] === "page_view"));
  const all = await hits(page);
  expect(all.length).toBeGreaterThan(2);
  expect(all.join("\n")).not.toContain(token);
  expect(all.join("\n")).toContain("/m/[token]");
});

test("유입 경로(?from=·utm)는 남기고 다른 쿼리는 버려요", async ({ page }) => {
  await page.route("**/googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/?from=story&utm_source=instagram&secret=abc#x");
  await page.waitForFunction(() => (window.dataLayer ?? []).some((x) => (x as ArrayLike<unknown>)[1] === "page_view"));
  const all = (await hits(page)).join("\n");
  expect(all).toContain("/?from=story&utm_source=instagram");
  expect(all).not.toContain("secret");
});
