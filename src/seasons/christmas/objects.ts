/**
 * 크리스마스 편지를 담는 오브제 (A03, Figma v3.3 3293:50794 순서).
 * code 는 서버 envelopeDesign 에 그대로 저장돼요(평문). 도착 전에도 주인 지도의 핀으로 보여요.
 * image: 3D 그림(1:1 투명 PNG)은 아직 없어서 비워 뒀어요. 생기면 public/seasons/christmas/objects/ 에 넣고 경로만 채우면 돼요
 */
export const CHRISTMAS_OBJECTS = [
  { code: "ENVELOPE", name: "봉투", image: null },
  { code: "BUNGEOPPANG", name: "붕어빵", image: null },
  { code: "SOCK", name: "양말", image: null },
  { code: "SNOWMAN", name: "눈사람", image: null },
] as const satisfies readonly { code: string; name: string; image: string | null }[];

export type ChristmasObject = (typeof CHRISTMAS_OBJECTS)[number];
export type ObjectCode = ChristmasObject["code"];

/** 처음 들어오면 고른 상태: 기본 봉투 */
export const DEFAULT_OBJECT: ObjectCode = "ENVELOPE";

/** 서버에 저장된 값이 목록에 있으면 그 오브제, 없으면(처음 · 모르는 값) undefined */
export const findObject = (code: string | null | undefined): ChristmasObject | undefined =>
  CHRISTMAS_OBJECTS.find((o) => o.code === code);
