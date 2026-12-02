import type { Metadata } from "next";

// 공유 링크 페이지는 검색에 노출하지 않는다
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function VisitorLayout({ children }: LayoutProps<"/c">) {
  return children;
}
