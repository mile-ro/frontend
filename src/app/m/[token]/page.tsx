import type { Metadata } from "next";

// 관리 링크 토큰이 Referer·검색으로 새지 않게. GA에는 /m/[token]으로 바꿔 보낸다(analytics)
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/**
 * 관리 링크로 들어옴 → POST /api/milemaps/sessions { manageToken } → 성공: 새 화면 없이 /map?recovered=1 (C10 토스트) / 실패: C10-b 옛 링크 안내
 * 담당: features/manage-link (RecoverScreen)
 */
export default function Page() {
  return <main>C10 관리 링크 확인 중</main>;
}
