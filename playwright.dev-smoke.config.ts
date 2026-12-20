import { defineConfig, devices } from "@playwright/test";

/**
 * 실제 개발 서버 대상 읽기 전용 스모크. 기존 목업 E2E(playwright.config.ts · e2e/)와 완전히 분리돼 있어요.
 *
 *   DEV_SMOKE_URL=https://<개발 서버>/c/<mapId> npm run e2e:dev-smoke
 *
 * - webServer 없음: 서버를 띄우지 않고 DEV_SMOKE_URL 만 열어요. globalSetup 은 이전 결과 폴더만 지워요
 * - 서버에 데이터를 만들거나 지우지 않아요(스펙이 GET 외 요청을 막아요). 자세히는 e2e-smoke/dev-smoke.spec.ts
 * - 결과: e2e-smoke-results/ (실패 증거 + report.md · report.json), e2e-smoke-report/ (html)
 */
export default defineConfig({
  testDir: "./e2e-smoke",
  globalSetup: "./e2e-smoke/global-setup.ts",
  outputDir: "e2e-smoke-results/pw",
  fullyParallel: false,
  workers: 1, // 항목 결과를 한 리포트로 모으고, 개발 서버에 부담을 주지 않으려고
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e-smoke-report" }]],
  use: {
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // 헤드리스에서도 WebGL 이 돌게 소프트웨어 렌더러를 켜요
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
});
