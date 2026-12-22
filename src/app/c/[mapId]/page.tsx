import { Suspense } from "react";
import { ScreenLayout } from "@/shared/ui";
import { VisitorMapPage } from "./VisitorMapPage";

/**
 * C01 공유 링크(스토리)로 들어온 방문자. 인앱 그대로, 로그인 없음
 * - 세션 주인(isOwner)이면 /map 으로
 * - 쿠키를 잃은 주인도 여기로 온다 → 「나도 받아 보기」 → /start 「이미 마일섬이 있으신가요?」 → /map (C09)
 * - 마일섬 불러오기와 버튼 동작은 브라우저에서 (VisitorMapPage). 주소의 mapId 는 요청 때만 알 수 있어서
 *   Suspense 로 감싸고, 그 전에는 빈 밤 지도 바탕만 먼저 보여 줘요
 * 담당: features/christmas-map (VisitorMapScreen)
 */
export default function Page() {
  return (
    <Suspense fallback={<ScreenLayout theme="map" />}>
      <VisitorMapPage />
    </Suspense>
  );
}
