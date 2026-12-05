import type { Metadata } from "next";
import { Suspense } from "react";
import { ScreenLayout } from "@/shared/ui";
import { WriteFlow } from "./WriteFlow";

export const metadata: Metadata = { title: "편지 쓰기" };

/**
 * 방문자 편지 남기기: C02 편지 쓰기 → A03 오브제 → A03-b 스티커 → A07 출발 위치 → A08 봉인 → C04 완료 (→ C04-b)
 * 주소의 mapId 는 요청 때만 알 수 있어서 Suspense 로 감싸요(빈 화면 먼저)
 * 담당: features/map-letter
 */
export default function Page() {
  return (
    <Suspense fallback={<ScreenLayout />}>
      <WriteFlow />
    </Suspense>
  );
}
