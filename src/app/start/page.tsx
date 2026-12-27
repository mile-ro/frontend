import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { publicEnv } from "@/shared/config/public-env";
import { DevStartGate } from "./DevStartGate";
import { StartFlow } from "./StartFlow";

export const metadata: Metadata = { title: "마일섬 만들기" };

/**
 * A02 닉네임 · 마일섬 이름 → A07 내 마일섬 위치(실패 시 토스트 후 직접 선택) → 생성 → /map?new=1 (C00)
 * - 시즌이 끝났으면 첫 화면(종료 화면)으로. 서버도 12/25 부터는 만들기를 막아요(SEASON_CLOSED)
 * - 세션에 마일섬이 이미 있으면 /map 으로 (마일섬 두 개 방지)
 * - dev 서버에서는 테스터가 아니면 운영(milero.kr)으로 보내요 (DevStartGate)
 * 담당: features/onboarding + entities/sigungu/ui
 */
export default function Page() {
  if (publicEnv.seasonEnded) redirect("/");
  return publicEnv.appEnv === "dev" ? <DevStartGate><StartFlow /></DevStartGate> : <StartFlow />;
}
