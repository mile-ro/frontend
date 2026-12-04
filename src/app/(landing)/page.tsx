import { Landing } from "./Landing";

/**
 * A01 랜딩 (크리스마스)
 * - 정적 페이지로 유지: infra deploy.sh 헬스 체크(GET /)가 백엔드와 무관하게 200
 * - ?from=story(스토리 카드)로도 들어온다
 * - 세션 확인과 버튼 동작은 브라우저에서 (Landing)
 */
export default function Page() {
  return <Landing />;
}
