import { publicEnv } from "@/shared/config/public-env";
import { Landing } from "./Landing";
import { SeasonEndLanding } from "./SeasonEndLanding";

/**
 * A01 첫 화면 (크리스마스)
 * - 시즌이 끝나서 종료 화면(SeasonEndLanding)을 보여요. 시즌 중 첫 화면(Landing)은 다음 시즌에 다시 쓰려고 그대로 둬요
 *   되돌리기: 빌드할 때 NEXT_PUBLIC_SEASON_ENDED=0 (shared/config/public-env)
 * - 정적 페이지로 유지: infra deploy.sh 헬스 체크(GET /)가 백엔드와 무관하게 200
 * - 세션 확인과 버튼 동작은 브라우저에서
 */
export default function Page() {
  return publicEnv.seasonEnded ? <SeasonEndLanding /> : <Landing />;
}
