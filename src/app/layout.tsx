import type { Metadata, Viewport } from "next";
import "./globals.css";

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
  themeColor: "#FFFFFF",
};

// TODO(공통 기반 이슈): 시즌(data-season·토큰), TanStack Query Provider, GA(AnalyticsProvider)를 여기서 감싼다
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
