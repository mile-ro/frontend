import { Suspense } from "react";
import { MyMapPage } from "./MyMapPage";

/**
 * 내 마일맵 (주인). 시트·토스트를 언제 띄울지는 MyMapPage 에서 조합한다.
 * - C03 내 마일맵 · C03-s 공유 링크 시트 · C03-m 메뉴 · C03-n 관리 링크 새로 받기 확인
 * - ?new=1 → C00 관리 링크 저장 시트 → C00-b 복사 토스트
 * - ?recovered=1 → C10 토스트 (관리 링크로 들어옴)
 * - 세션 없음 → C09 관리 링크로 열어 주세요 / opensAt 이후 → /map/open / closesAt 이후 첫 진입 → C08
 * 조합: features/christmas-map + share-link + manage-link
 */
export default function Page() {
  // useSearchParams 는 요청마다 달라서 Suspense 안에서 읽어요
  return (
    <Suspense>
      <MyMapPage />
    </Suspense>
  );
}
