/**
 * 시나리오별 dev 서버. NEXT_PUBLIC_* 는 컴파일 때 박혀서 env 마다 서버가 따로 있어야 해요.
 * 새 시나리오가 필요하면 여기에 한 줄 추가하고, 테스트 파일 위에서 test.use({ baseURL: url("이름") }) 로 골라요.
 *
 * 목업 시각(NOW)은 서버 기동이 아니라 "브라우저가 목업 모듈을 불러온 때"부터 흘러요(새로고침하면 NOW 로 되돌아가요).
 * 그래서 page.goto 직전에 서버를 띄울 필요 없이, NOW 를 오픈 몇 초 전에 두고 테스트 안에서 기다리면 돼요.
 */
const OPEN = "2026-12-25T00:00:00+09:00";

export const servers = {
  default: { port: 3201, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "default" } },
  noSession: { port: 3202, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "no-session" } },
  empty: { port: 3203, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "empty" } },
  /** 오픈 5초 전 */
  nearOpen: { port: 3204, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "default", NEXT_PUBLIC_API_MOCK_NOW: "2026-12-24T23:59:55+09:00" } },
  /** 오픈 이후(12/25 09:00) */
  afterOpen: { port: 3205, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "default", NEXT_PUBLIC_API_MOCK_NOW: "2026-12-25T09:00:00+09:00" } },
  /** 오픈 30초 전: 쓰던 중에 넘어가는 시나리오 (작성 화면 진입 + 입력 + 봉인까지 갈 시간. 느린 환경에서도 봉인이 0시 전에 끝나게 넉넉히 둬요) */
  nearOpenWriting: { port: 3206, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "default", NEXT_PUBLIC_API_MOCK_NOW: "2026-12-24T23:59:30+09:00" } },
  /** GA 켜짐(가짜 id). e2e/analytics.spec.ts 에서 gtag 호출 인자를 검사해요 */
  analytics: { port: 3208, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "default", NEXT_PUBLIC_GA_ID: "G-E2ETEST01" } },
  /** 시즌 종료: 첫 화면이 종료 화면이고 만들기가 닫혀요 */
  seasonEnded: { port: 3209, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "no-session", NEXT_PUBLIC_SEASON_ENDED: "1", NEXT_PUBLIC_API_MOCK_NOW: "2026-12-28T12:00:00+09:00" } },
  /** 프리소마 행사 화면 (개발 서버 전용). 명부용 섬은 목업의 친구 마일섬을 빌려 써요 */
  presoma: { port: 3210, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "new-user", NEXT_PUBLIC_APP_ENV: "dev", NEXT_PUBLIC_PRESOMA_ROSTER_ID: "8d1b2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e" } },
  newUser: { port: 3207, env: { NEXT_PUBLIC_API_MOCK_SCENARIO: "new-user" } },
} as const;

export type ServerName = keyof typeof servers;
export const url = (name: ServerName) => `http://localhost:${servers[name].port}`;
export { OPEN };

/** 목업 데이터의 고정 id (src/shared/api/mock/data.ts) */
export const OWNER_MAP_ID = "3f2a8c1e-7b4d-4e9a-9c1b-2d5e6f7a8b9c";
export const FRIEND_MAP_ID = "8d1b2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
