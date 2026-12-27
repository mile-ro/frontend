import { mkdirSync, writeFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { servers } from "./e2e/servers";

/**
 * 실행: npm run e2e            (dev 서버 10개를 포트 3201~3210 에 띄우고 끝나면 내려요)
 *       E2E_REUSE=1 npm run e2e  (이미 떠 있는 서버를 재사용: 반복 실행이 빨라요)
 * 서버 · 시나리오 env 는 e2e/servers.ts. 브라우저는 처음 한 번 npx playwright install chromium
 */
// dev 서버마다 빌드 폴더와 tsconfig 를 나눠야 한 폴더에서 동시에 떠요 (next.config.ts 의 NEXT_DIST_DIR · NEXT_TSCONFIG)
const cache = "node_modules/.cache/e2e";
mkdirSync(cache, { recursive: true });
writeFileSync(
  `${cache}/tsconfig.json`,
  JSON.stringify({ extends: "../../../tsconfig.json", include: ["../../../next-env.d.ts", "../../../src/**/*.ts", "../../../src/**/*.tsx"] }),
);

const mobile = {
  ...devices["Pixel 7"],
  viewport: { width: 390, height: 844 },
  locale: "ko-KR",
  timezoneId: "Asia/Seoul",
};

export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  timeout: 60_000, // dev 서버는 첫 방문 컴파일이 느려요
  expect: { timeout: 15_000 },
  globalSetup: "./e2e/global-setup.ts",
  use: { ...mobile, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "mobile", use: {} },
    // 인스타 인앱 브라우저 흉내 (UA 만. clipboard · 파일 선택 · 카톡 SDK 동작은 실기기에서만 확인돼요)
    {
      name: "instagram",
      grep: /@inapp/,
      use: { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Instagram 330.0.0.0.0 Android" },
    },
    // iOS 사파리 엔진. @webkit 태그만 (뒤로가기 · 키 입력 같은 엔진 차이가 큰 것). 실기기 iOS 와는 달라요(inert · pointermove · 리사이즈 등)
    { name: "webkit", grep: /@webkit/, use: { ...devices["iPhone 14"], locale: "ko-KR", timezoneId: "Asia/Seoul" } },
    // 동작 줄이기 설정
    { name: "reduced-motion", grep: /@motion/, use: { reducedMotion: "reduce" } },
  ],
  webServer: Object.values(servers).map(({ port, env }) => ({
    command: `npx next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: Boolean(process.env.E2E_REUSE),
    timeout: 420_000, // 서버 10개를 한 번에 띄우면 느린 머신에서 3분을 넘겨요
    gracefulShutdown: { signal: "SIGTERM" as const, timeout: 5_000 },
    env: {
      NEXT_PUBLIC_API_MOCK: "1",
      NEXT_PUBLIC_GA_ID: "",
      NEXT_PUBLIC_SEASON_ENDED: "0", // 시즌 중 화면을 검사해요. 종료 화면은 seasonEnded 서버에서
      NEXT_DIST_DIR: `${cache}/${port}`,
      NEXT_TSCONFIG: `${cache}/tsconfig.json`,
      NEXT_PUBLIC_API_MOCK_NOW: "2026-12-22T12:00:00+09:00", // 실제 날짜를 쓰면 12/25 이후에 시즌 중 시험이 모두 깨져요
      ...env,
    },
  })),
});
