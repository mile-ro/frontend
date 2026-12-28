/**
 * 목업 데이터와 메모리 저장소. 새로고침하면 처음 상태로 돌아가요.
 * 모양은 backend docs/milemap-api.md 계약서를 그대로 따라요.
 * envelopeDesign 값은 3D 마일로 옷 코드(MILO_SANTA 등, #102), 예전 오브제 코드(MILO · ENVELOPE · BUNGEOPPANG · TREE · GIFT), 사진 스티커 PHOTO 예요.
 */
import { publicEnv } from "@/shared/config/public-env";

export const OWNER_MAP_ID = "3f2a8c1e-7b4d-4e9a-9c1b-2d5e6f7a8b9c"; // 내 마일맵 (혜지)
export const FRIEND_MAP_ID = "8d1b2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e"; // 친구 마일맵 (커비) → /c/{id} 로 편지 쓰기
export const OPENS_AT = "2026-12-25T00:00:00+09:00";
export const SEASON_END = "2027-01-01T00:00:00+09:00";
export const ORIGIN = "https://milero.kr";

export const NICKNAME_POOL = [
  "커비", "소니", "미니", "감자", "신지", "에디", "카일", "카티", "해나", "훈", "데이빗", "미아", "옴마",
  "감야", "우찬", "카본", "상현", "지니", "뚜뚜", "쳇쳇", "스카이", "테리", "도리", "로보", "아크",
];

type Photo = { key: string; layout: { x: number; y: number; scale: number } | null };
export type MockLetter = {
  letterId: number;
  mapId: string;
  mine: boolean; // 지금 사용자가 쓴 편지인지
  senderNickname: string;
  envelopeDesign: string | null;
  envelopeDecoration: unknown;
  envelopeImageKey: string | null;
  characterFaceKey?: string;
  content: string | null;
  photo: Photo | null;
  departureSigunguCode: string | null;
  status: "DRAFT" | "SEALED";
  departedAt: string | null; // 봉인 시각 = 출발 시각
  firstOpenedAt: string | null;
};
/** 장식 배치(랜드마크). 백엔드 docs/milemap-api.md 의 GET/PUT /api/milemaps/{id}/landmarks 와 같은 모양 */
export type MockLandmarkLayout = {
  placements: Record<string, { code: string; site: number | null; turn: number }>; // 키 "0"~"3" = 랜드마크 종류
  grown: string[]; // 한 번이라도 놓아서 자란 종류 (회수해도 남아요)
};

export type MockMap = { milemapId: string; name: string; ownerSigunguCode: string; isOwner: boolean };

const received = (
  letterId: number, senderNickname: string, envelopeDesign: string, departureSigunguCode: string, content: string, departedAt: string,
): MockLetter => ({
  letterId, mapId: OWNER_MAP_ID, mine: false, senderNickname, envelopeDesign,
  envelopeDecoration: { stickers: [{ key: "star", x: 0.4, y: 0.2 }] }, envelopeImageKey: null,
  content, photo: null, departureSigunguCode, status: "SEALED", departedAt, firstOpenedAt: null,
});

function initialState() {
  const scenario = publicEnv.apiMockScenario;
  const maps = new Map<string, MockMap>([
    [FRIEND_MAP_ID, { milemapId: FRIEND_MAP_ID, name: "커비", ownerSigunguCode: "26350", isOwner: false }],
  ]);
  if (scenario !== "new-user") {
    maps.set(OWNER_MAP_ID, { milemapId: OWNER_MAP_ID, name: "혜지", ownerSigunguCode: "11440", isOwner: true });
  }
  const letters: MockLetter[] = scenario === "empty" || scenario === "new-user" ? [] : [
    received(101, "커비", "GIFT", "26350", "혜지야 메리 크리스마스. 올해 같이 다닌 전시들 정말 좋았어. 내년에도 잘 부탁해.", "2026-12-03T21:10:00+09:00"),
    received(102, "감자", "BUNGEOPPANG", "50110", "제주에서 보내! 귤 많이 보낼게.", "2026-12-05T10:00:00+09:00"),
    received(103, "아크", "TREE", "47130", "경주에서 트리 하나 보내요.", "2026-12-07T19:30:00+09:00"),
    received(104, "미아", "ENVELOPE", "41135", "판교 퇴근길에 쓰는 편지.", "2026-12-10T22:00:00+09:00"),
    received(105, "도리", "GIFT", "30170", "대전 성심당 빵 같이 먹자.", "2026-12-12T13:20:00+09:00"),
    received(106, "로보", "TREE", "11680", "강남에서 보내는 짧은 편지.", "2026-12-14T08:45:00+09:00"),
    // 같은 시군구에서 온 편지 (지도에서 흩어 보이는지 확인용)
    received(107, "루돌프", "ENVELOPE", "11680", "강남역에서 쓰는 두 번째 강남 편지.", "2026-12-02T12:00:00+09:00"),
    received(108, "별", "BUNGEOPPANG", "11680", "붕어빵 사 들고 가는 길이야.", "2026-12-04T18:30:00+09:00"),
    received(109, "눈꽃", "GIFT", "11680", "강남에서 선물 하나 더.", "2026-12-06T09:15:00+09:00"),
    received(110, "호두", "MILO", "26350", "해운대 바다 보면서 써.", "2026-12-08T20:00:00+09:00"),
  ];
  // 프리소마(#221): 명부용 섬을 친구 마일섬으로 빌려 쓸 때, 먼저 입장한 두 명(카일 · 테리 멘토님)의 섬과 명부 편지를 깔아 둬요
  if (publicEnv.appEnv === "dev" && publicEnv.presomaRosterId === FRIEND_MAP_ID) {
    maps.set(publicEnv.presomaReviewId, { milemapId: publicEnv.presomaReviewId, name: "후기", ownerSigunguCode: "26410", isOwner: false });
    for (const [i, [seat, name, mapId, entry]] of ([
      ["b32", "카일", "5c0a1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d", "b32_XAodLj9ASluMbX6PmgscLQ"],
      ["mt0", "테리", "6d1b2e3f-4051-4b6c-9d7e-8f9a0b1c2d3e", "mt0_bRsuP0BRS2ydfo-aCxwtPg"],
    ] as const).entries()) {
      maps.set(mapId, { milemapId: mapId, name, ownerSigunguCode: "26410", isOwner: false });
      letters.push({ ...received(900 + i, name, entry, "26410", `${seat} ${name}`, "2026-12-20T15:00:00+09:00"), mapId: FRIEND_MAP_ID });
    }
  }
  return {
    hasSession: scenario !== "no-session",
    maps,
    letters: new Map(letters.map((l) => [l.letterId, l])),
    // 마일맵별 장식 배치. 없으면 "저장한 적 없음"(빈 배치). 기찻길은 프론트가 자동으로 만들어서 저장하지 않아요
    layouts: new Map<string, MockLandmarkLayout>(scenario === "default" ? [[OWNER_MAP_ID, {
      // 보상 종류는 출발 시군구 코드로 정해져요: 11680 → 2, 26350 → 0, 50110 → 1 (백엔드 #78 과 같은 식)
      placements: {
        "0": { code: "26350", site: null, turn: 0 },
        "1": { code: "50110", site: null, turn: 1 },
        "2": { code: "11680", site: null, turn: 0 },
      },
      grown: ["0", "1", "2"],
    }]] : []),
    nextLetterId: 1001,
    manageToken: "mock-manage-token",
  };
}

export const store = initialState();

/**
 * 목업 서버 시각. NEXT_PUBLIC_API_MOCK_NOW 가 있으면 그 시각에서 출발해 기기 시계대로 흘러가요 (0시를 넘기는 시나리오용).
 * 시연용으로 주소에 ?mockNow=2026-12-25T09:00:00%2B09:00 을 붙이면 그 시각이 이긴다(이 탭 동안 기억, ?mockNow= 로 지워요)
 */
const mockStart = Date.now();
function urlMockNow() {
  if (typeof window === "undefined") return undefined;
  const asked = new URLSearchParams(window.location.search).get("mockNow");
  try {
    if (asked !== null) {
      if (asked) sessionStorage.setItem("mockNow", asked); else sessionStorage.removeItem("mockNow");
    }
    return sessionStorage.getItem("mockNow") ?? undefined;
  } catch {
    return asked || undefined;
  }
}
const startAt = urlMockNow() ?? publicEnv.apiMockNow;
export function mockNow(): number {
  const base = startAt ? Date.parse(startAt) : NaN;
  return Number.isNaN(base) ? Date.now() : base + (Date.now() - mockStart);
}

/** 센 대상 편지 = 봉인된 편지 (목업에는 숨긴 편지 없음) */
export const countedLetters = (mapId: string) =>
  [...store.letters.values()].filter((l) => l.mapId === mapId && l.status === "SEALED");

/** 계약서 §0 마일맵 상태 계산 (위에서부터 먼저 맞는 것) */
export function mapStatus(mapId: string) {
  const now = mockNow();
  if (now >= Date.parse(SEASON_END)) return "CLOSED";
  if (now < Date.parse(OPENS_AT)) return "COLLECTING";
  const counted = countedLetters(mapId);
  return counted.length > 0 && counted.every((l) => l.firstOpenedAt) ? "OPENED" : "READY_TO_OPEN";
}

/** 마일맵에 아직 안 쓴 이름을 무작위로. 다 쓰면 전체에서, except(지금 이름)는 빼요 */
export function pickNickname(mapId: string, except?: string) {
  const used = new Set([...store.letters.values()].filter((l) => l.mapId === mapId).map((l) => l.senderNickname));
  const unused = NICKNAME_POOL.filter((n) => !used.has(n) && n !== except);
  const pool = unused.length > 0 ? unused : NICKNAME_POOL.filter((n) => n !== except);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** S3 읽기 주소 대신 쓰는 그림 (목업은 실제 파일이 없어요) */
export const mockImageUrl = (key: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="48" fill="#EEF2F0"/><text x="50%" y="50%" text-anchor="middle" font-size="28" fill="#5E6964">${key.split("/").pop()}</text></svg>`)}`;
