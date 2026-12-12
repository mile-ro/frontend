import type { Metadata } from "next";
import { Suspense } from "react";
import { ScreenLayout } from "@/shared/ui";
import { RecoverPage } from "./RecoverPage";

// 관리 링크 토큰이 Referer·검색으로 새지 않게. GA에는 /m/[token]으로 바꿔 보낸다(analytics)
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/**
 * C10 관리 링크로 진입 → POST /api/milemaps/sessions { token }
 * - 성공: 새 화면 없이 /map?recovered=1 (C10 토스트 「내 마일섬을 찾았어요」)
 * - 쓸 수 없는 링크(404 INVALID_MANAGE_TOKEN): C10-b 「만료된 링크예요」 + 붙여넣기
 * 주소의 토큰은 요청 때만 알 수 있어서 Suspense 로 감싸요. 담당: features/manage-link
 */
export default function Page({ params }: PageProps<"/m/[token]">) {
  return (
    <Suspense fallback={<ScreenLayout />}>
      <RecoverPage params={params} />
    </Suspense>
  );
}
