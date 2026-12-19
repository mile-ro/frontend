import type { Metadata } from "next";
import { Suspense } from "react";
import { ScreenLayout } from "@/shared/ui";
import { WriteFlow } from "./WriteFlow";

export const metadata: Metadata = { title: "편지 쓰기" };

/**
 * 방문자 편지 남기기 (#106): B2 오브제 담기 → 닉네임 → B4 출발 위치 → B5 편지 쓰기 → B6 전달 → B7 완료 (→ B7-o). B2 ~ B6 은 3D 무대 하나 위에서
 * 주소의 mapId 는 요청 때만 알 수 있어서 Suspense 로 감싸요(앞뒤 화면과 같은 밤하늘 먼저)
 * 담당: features/map-letter
 */
export default function Page() {
  return (
    <Suspense fallback={<ScreenLayout theme="map" />}>
      <WriteFlow />
    </Suspense>
  );
}
