/**
 * C01 공유 링크(스토리)로 들어온 방문자. 인앱 그대로, 로그인 없음
 * - 세션 주인(isOwner)이면 /map 으로
 * - 쿠키를 잃은 주인도 여기로 온다 → [내 마일맵이에요] → /map (C09)
 * 담당: features/christmas-map (VisitorMapScreen)
 */
export default function Page() {
  return <main>C01 방문자 마일맵</main>;
}
