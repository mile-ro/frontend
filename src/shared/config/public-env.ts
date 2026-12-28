/**
 * NEXT_PUBLIC_* 모음. 빌드할 때 값이 코드에 박혀요(운영 컨테이너에는 런타임 env가 없어요).
 * process.env.NEXT_PUBLIC_XXX 는 이렇게 글자 그대로 써야 Next가 바꿔 넣어요.
 */
export const publicEnv = {
  /** 배포 환경: local | dev | production */
  appEnv: process.env.NEXT_PUBLIC_APP_ENV ?? "local",
  /** 시즌 종료: 첫 화면이 종료 화면이 되고 마일섬 만들기(/start)를 닫아요. "0"으로 빌드하면 시즌 중 화면으로 돌아가요 */
  seasonEnded: process.env.NEXT_PUBLIC_SEASON_ENDED !== "0",
  /** 스토리 카드에 찍히는 메인 주소 */
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "",
  /** 프리소마 참가자 명부용 섬 ID(개발 서버, mile-ro/backend#104). 공개돼도 되는 값이에요. env 는 목업 · e2e 에서 바꿔 끼울 때만 써요 */
  presomaRosterId: process.env.NEXT_PUBLIC_PRESOMA_ROSTER_ID || "25b149c6-d5c6-4bff-be1f-594cf5570e69",
  /** 프리소마 후기 섬 ID(개발 서버). 공개돼도 되는 값이에요(관리 링크는 저장소에 넣지 않아요). env 는 목업 · e2e 에서 바꿔 끼울 때만 써요 */
  presomaReviewId: process.env.NEXT_PUBLIC_PRESOMA_REVIEW_ID || "7ed658d5-bbe0-4c49-9413-87712e3311df",
  /** GA4 측정 ID(G-XXXX). 비우면 GA가 완전히 꺼져요 */
  gaId: process.env.NEXT_PUBLIC_GA_ID ?? "",
  /** 카카오 JS SDK 키 (관리 링크를 카톡 「나와의 채팅」에 보내기). 없으면 링크 복사로 대신해요 */
  kakaoJsKey: process.env.NEXT_PUBLIC_KAKAO_JS_KEY ?? "",
  /** 지도 벡터 타일(TileJSON, OpenMapTiles 스키마). 기본은 OpenFreeMap(키 없음 · SLA 없음). 운영은 우리 서버로 바꿀 예정 */
  mapTilesUrl: process.env.NEXT_PUBLIC_MAP_TILES_URL || "https://tiles.openfreemap.org/planet",
  /** "1"이면 백엔드 대신 shared/api/mock 이 응답해요 (로컬 개발 전용) */
  apiMock: process.env.NEXT_PUBLIC_API_MOCK === "1",
  /** 목업 상황: default(주인 + 친구 마일섬) · new-user(마일섬 없음) · no-session(쿠키 없음) · empty(받은 편지 0통) */
  apiMockScenario: process.env.NEXT_PUBLIC_API_MOCK_SCENARIO ?? "default",
  /** 목업 서버 시각(ISO). 예: 2026-12-25T09:00:00+09:00 → 12/25 이후 화면 확인 */
  apiMockNow: process.env.NEXT_PUBLIC_API_MOCK_NOW,
} as const;
