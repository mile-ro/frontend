import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { PageViewTracker } from "@/analytics/PageViewTracker";
import { linkPreview } from "@/shared/config/link-preview";
import { publicEnv } from "@/shared/config/public-env";
import { Providers } from "./providers";
import "./globals.css";
import "@/seasons/christmas/theme.css";

// UI 글꼴: 갈무리11(Galmuri11, quiple 제작, https://github.com/quiple/galmuri, OFL-1.1)
// 한글 전체 · 기본 라틴 · 자주 쓰는 기호만 남긴 woff2예요. 보통(400)과 굵게(700) 두 벌이라 굵은 글씨도 픽셀이 뭉개지지 않아요
const galmuri = localFont({
  src: [
    { path: "./fonts/galmuri11.woff2", weight: "400", style: "normal" },
    { path: "./fonts/galmuri11-bold.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-galmuri",
});

// 카운트다운 점 숫자만 쓰는 도스이야기 굵은체(DOSIyagiBoldface, leedheo 제작, https://github.com/hurss/fonts, MIT).
// 카운트다운이 있는 화면(지도 · 시작)에서만 받으면 돼서 미리 받지 않아요(preload: false)
const dosIyagi = localFont({
  src: "./fonts/dos-iyagi-boldface.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  preload: false,
  variable: "--font-dos-iyagi",
});

const DESCRIPTION = "크리스마스에 한꺼번에 열리는 친구들의 편지";
export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl || "http://localhost:3000"), // 미리보기 그림은 전체 주소여야 떠요
  title: { default: "마일로", template: "%s · 마일로" },
  description: DESCRIPTION,
  ...linkPreview("마일로", DESCRIPTION),
};

// 인앱 브라우저(인스타·카톡) 기준: 노치·하단 바 safe-area 사용, 키보드가 올라오면 레이아웃을 줄여 하단 CTA가 가려지지 않게
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#F8F9FA",
};

// MVP는 크리스마스만 있어서 data-season을 고정한다. 화면 테마(지도 · 밤하늘)는 각 화면 루트의 data-theme로 고른다
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" data-season="christmas" className={`${galmuri.variable} ${dosIyagi.variable}`}>
      <body>
        <Suspense>
          <PageViewTracker />
        </Suspense>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
