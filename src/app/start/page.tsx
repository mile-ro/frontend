import type { Metadata } from "next";
import { StartFlow } from "./StartFlow";

export const metadata: Metadata = { title: "마일맵 만들기" };

/**
 * A02 닉네임 · 마일맵 이름 → A07 내 마일맵 위치(실패 시 토스트 후 직접 선택) → 생성 → /map?new=1 (C00)
 * - 세션에 마일맵이 이미 있으면 /map 으로 (마일맵 두 개 방지)
 * 담당: features/onboarding + entities/sigungu/ui
 */
export default function Page() {
  return <StartFlow />;
}
