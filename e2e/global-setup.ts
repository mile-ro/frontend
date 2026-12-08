import { chromium } from "@playwright/test";
import { FRIEND_MAP_ID, servers, url, type ServerName } from "./servers";

/**
 * dev 서버는 첫 방문 때 라우트를 컴파일해서 몇 초씩 걸려요. 오픈 시각이 흐르는 테스트가 컴파일 시간에 흔들리지 않게
 * 실제 브라우저로 미리 한 번씩 열어 둬요(클라이언트 청크 · 목업 · 지도 코드까지).
 */
const routes = ["/", "/start", "/map", "/map/open", "/m/warm", `/c/${FRIEND_MAP_ID}`, `/c/${FRIEND_MAP_ID}/write`];

export default async function globalSetup() {
  const browser = await chromium.launch();
  try {
    await Promise.all(
      (Object.keys(servers) as ServerName[]).map(async (name) => {
        const page = await browser.newPage();
        for (const r of routes) await page.goto(url(name) + r, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => undefined);
        await page.close();
      }),
    );
  } finally {
    await browser.close();
  }
}
