/**
 * 크리스마스 편지를 담는 오브제 (A03, Figma v3.3 3293:50794 순서).
 * code 는 서버 envelopeDesign 에 그대로 저장돼요(평문). 도착 전에도 주인 지도의 핀으로 보여요.
 * image: Figma A03 의 3D 그림 원본(투명, 512×512 webp)
 */
export const CHRISTMAS_OBJECTS = [
  { code: "ENVELOPE", name: "봉투", image: "/seasons/christmas/objects/envelope.webp" },
  { code: "BUNGEOPPANG", name: "붕어빵", image: "/seasons/christmas/objects/bungeoppang.webp" },
  { code: "TREE", name: "트리", image: "/seasons/christmas/objects/tree.webp" },
  { code: "GIFT", name: "선물상자", image: "/seasons/christmas/objects/gift.webp" },
] as const satisfies readonly { code: string; name: string; image: string }[];

export type ChristmasObject = (typeof CHRISTMAS_OBJECTS)[number];
export type ObjectCode = ChristmasObject["code"];

/** A03 「사진」: 내 사진 스티커(A03-b)를 골랐다는 뜻. 스티커 파일은 envelopeImageKey 에 따로 있어요 */
export const PHOTO_DESIGN = "PHOTO";
export type EnvelopeChoice = ObjectCode | typeof PHOTO_DESIGN;

/** 처음 들어오면 고른 상태: 기본 봉투 */
export const DEFAULT_OBJECT: ObjectCode = "ENVELOPE";

/** 서버에 저장된 값이 목록에 있으면 그 오브제, 없으면(처음 · 모르는 값 · PHOTO) undefined */
export const findObject = (code: string | null | undefined): ChristmasObject | undefined =>
  CHRISTMAS_OBJECTS.find((o) => o.code === code);

/**
 * 편지 하나를 보여 줄 그림 (지도 핀 · C04 · A03).
 * 서버는 한 번 넣은 스티커 키를 비우지 못해서(PATCH 의 null = 그대로) 스티커가 있어도 오브제 값으로 정해요.
 * - PHOTO 이고 스티커 주소가 있으면 스티커
 * - 그 밖에는 고른 오브제 그림. 모르는 값 · 비어 있음 · 스티커 주소를 못 받음 → 기본 봉투
 */
export function envelopeArt(design: string | null | undefined, stickerUrl: string | null | undefined): string {
  if (design === PHOTO_DESIGN && stickerUrl) return stickerUrl;
  return (findObject(design) ?? findObject(DEFAULT_OBJECT)!).image;
}
