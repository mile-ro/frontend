import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { PageViewTracker } from "@/analytics/PageViewTracker";
import { Providers } from "./providers";
import "./globals.css";
import "@/seasons/christmas/theme.css";

// UI 글꼴: 도스이야기 굵은체(DOSIyagiBoldface, leedheo 제작, https://github.com/hurss/fonts, MIT)
// 한글 전체 · 기본 라틴 · 자주 쓰는 기호만 남긴 woff2예요. 굵기가 한 벌이라 모든 굵기에 같은 파일을 써서 가짜 굵게를 막아요
const dosIyagi = localFont({
  src: "./fonts/dos-iyagi-boldface.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-dos-iyagi",
});

export const metadata: Metadata = {
  title: { default: "마일로", template: "%s · 마일로" },
  description: "크리스마스에 한꺼번에 열리는 친구들의 편지",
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
    <html lang="ko" data-season="christmas" className={dosIyagi.variable}>
      <body>
        <Suspense>
          <PageViewTracker />
        </Suspense>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
