import type { Metadata } from "next";
import { linkPreview } from "@/shared/config/link-preview";

// 공유 링크 페이지는 검색에 노출하지 않는다
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  ...linkPreview("크리스마스 편지를 남겨 주세요", "12월 25일에 한꺼번에 열려요"),
};

export default function VisitorLayout({ children }: LayoutProps<"/c">) {
  return children;
}
