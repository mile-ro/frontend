/**
 * 백엔드 API 경로 (backend docs/milemap-api.md). 화면 이슈에서 쓰는 경로를 여기에 더해요.
 */
const id = (v: string | number) => encodeURIComponent(String(v));

export const endpoints = {
  // 마일섬 (POST /api/milemaps 만들기는 A07 #17 에서 더해요)
  milemap: (milemapId: string) => `/api/milemaps/${id(milemapId)}`, // GET 마일섬 보기 (주인 · 친구 공용)
  milemapSessions: "/api/milemaps/sessions", // POST { token } 관리 링크로 주인 세션 받기
  manageLink: (milemapId: string) => `/api/milemaps/${id(milemapId)}/manage-link`, // POST 관리 링크 새로 받기
  landmarks: (milemapId: string) => `/api/milemaps/${id(milemapId)}/landmarks`, // GET · PUT 랜드마크 장식 배치 (3D 마일맵)
  // 편지
  letters: "/api/letters", // POST 편지 초안 만들기 (201 새로 · 200 쓰던 초안)
  letter: (letterId: number) => `/api/letters/${id(letterId)}`, // GET 편지 하나 보기 · PATCH 임시 저장 (사진 붙이기도 photoKey 로 여기)
  letterNickname: (letterId: number) => `/api/letters/${id(letterId)}/nickname`, // POST 닉네임 다시 뽑기
  letterPhotoUploadUrl: (letterId: number) => `/api/letters/${id(letterId)}/photo/upload-url`, // POST 사진 올릴 주소 받기
  letterPhoto: (letterId: number) => `/api/letters/${id(letterId)}/photo`, // DELETE 사진 빼기
  letterCharacterFace: (letterId: number) => `/api/letters/${id(letterId)}/character-face`,
  letterSeal: (letterId: number) => `/api/letters/${id(letterId)}/seal`, // POST 봉인하기
  letterOpen: (letterId: number) => `/api/letters/${id(letterId)}/open`, // POST 받은 편지 열기 (12/25 이후, 주인)
  // 세션
  sessions: "/api/sessions", // POST 본문 없음 → 201 새 세션(Set-Cookie) · 200 이미 있음
  me: "/api/me", //             GET → { milemapId, milemapName, draftLetterId } · 401 NO_SESSION = 처음 온 사람
  writerCount: "/api/stats/writers", // GET → { count } 편지를 봉인한 사람 수(세션 없이, 서버 1분 캐시). 스토리 카드 「요정 N명이 함께하는 중」
  milemaps: "/api/milemaps", // POST { name, sigunguCode } → 201 { milemapId, shareUrl, manageUrl(이때 한 번뿐) }
} as const;
