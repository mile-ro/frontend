/**
 * A01 랜딩 (크리스마스)
 * - 정적 페이지로 유지: infra deploy.sh 헬스 체크(GET /)가 백엔드와 무관하게 200
 * - ?from=story(스토리 카드)로도 들어온다
 * - [내 마일맵 만들기] → /start, [이미 마일맵이 있어요] → /map (세션 있으면 C03, 없으면 C09)
 */
export default function Page() {
  return <main>A01 랜딩</main>;
}
