import { Suspense } from "react";
import { OpenPage } from "./OpenPage";

/**
 * 12/25 개봉: C05 오픈 → C06 스토리 뷰어 → C07 다 본 후
 * - 편지는 「마일섬 보기」 pins 의 letterId 로 한 통씩 POST /api/letters/{letterId}/open (C06, #9)
 * - 세션 없음 → /map(C09) / opensAt 전 · 시즌 종료 → /map
 * - C07 '관리 링크 새로 받기' → C03-n → C00(새로 받음)
 * 조합: features/christmas-open + manage-link
 */
export default function Page() {
  // useSearchParams 는 요청마다 달라서 Suspense 안에서 읽어요
  return (
    <Suspense>
      <OpenPage />
    </Suspense>
  );
}
