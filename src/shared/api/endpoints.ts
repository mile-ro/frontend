/**
 * 백엔드 API 경로 (backend docs/milemap-api.md). 화면 이슈에서 쓰는 경로를 여기에 더해요.
 */
export const endpoints = {
  sessions: "/api/sessions", // POST 본문 없음 → 201 새 세션(Set-Cookie) · 200 이미 있음
  me: "/api/me", //             GET → { milemapId, draftLetterId } · 401 NO_SESSION = 처음 온 사람
  milemaps: "/api/milemaps", // POST { name, sigunguCode } → 201 { milemapId, shareUrl, manageUrl(이때 한 번뿐) }
} as const;
