import type { MiloOutfit } from "./milo-3d";

/**
 * B2 에서 고르는 3D 마일로 옷 (#102). 첫 칸(초록 옷 「마일로」)이 기본이에요. code 는 서버 envelopeDesign 에 그대로 저장돼요(서버는 ^[A-Za-z0-9_-]{1,30}$ 만 봐요).
 * image: 같은 3D 모형을 렌더한 2D 그림(투명 512 webp). 지도 핀 · 편지지 · 봉인 화면에 써요
 * paper: 편지지 테두리로 쓸 예전 오브제(theme.css --letter-frame-*)
 */
export const MILO_OUTFITS = [
  { code: "MILO_ELF", outfit: "elf", label: "마일로", image: "/seasons/christmas/objects/milo-elf.webp", paper: "MILO" },
  { code: "MILO_SANTA", outfit: "santa", label: "산타", image: "/seasons/christmas/objects/milo-santa.webp", paper: "ENVELOPE" },
  { code: "MILO_SNOWMAN", outfit: "snowman", label: "눈사람", image: "/seasons/christmas/objects/milo-snowman.webp", paper: "TREE" },
  { code: "MILO_REINDEER", outfit: "reindeer", label: "루돌프", image: "/seasons/christmas/objects/milo-reindeer.webp", paper: "GIFT" },
  { code: "MILO_BUNGEO", outfit: "bungeo", label: "붕어빵", image: "/seasons/christmas/objects/milo-bungeo.webp", paper: "BUNGEOPPANG" },
] as const satisfies readonly { code: string; outfit: MiloOutfit; label: string; image: string; paper: string }[];

/**
 * 예전 B2 오브제 (Figma 3293:50794). 이제 고르기에는 안 나오고, 이미 이 값으로 보낸 편지를 그릴 때만 써요.
 * image: Figma 의 3D 그림 원본(투명, 512×512 webp). 오브제마다 편지지 테두리 색이 있어요(theme.css --letter-frame-*)
 */
const LEGACY_OBJECTS = [
  { code: "MILO", name: "마일로", image: "/seasons/christmas/objects/milo.webp" },
  { code: "ENVELOPE", name: "봉투", image: "/seasons/christmas/objects/envelope.webp" },
  { code: "BUNGEOPPANG", name: "붕어빵", image: "/seasons/christmas/objects/bungeoppang.webp" },
  { code: "TREE", name: "트리", image: "/seasons/christmas/objects/tree.webp" },
  { code: "GIFT", name: "선물상자", image: "/seasons/christmas/objects/gift.webp" },
] as const satisfies readonly { code: string; name: string; image: string }[];

const ALL_OBJECTS = [...MILO_OUTFITS, ...LEGACY_OBJECTS];
export type ChristmasObject = (typeof ALL_OBJECTS)[number];
export type ObjectCode = ChristmasObject["code"];
export type MiloOutfitObject = (typeof MILO_OUTFITS)[number];

/** A03 「사진」: 내 사진 스티커(A03-b)를 골랐다는 뜻. 스티커 파일은 envelopeImageKey 에 따로 있어요 */
export const PHOTO_DESIGN = "PHOTO";
export type EnvelopeChoice = ObjectCode | typeof PHOTO_DESIGN;

/** 처음 들어오면 고른 상태 · 모르는 값이면 보여 줄 오브제: 기본 마일로 */
export const DEFAULT_OBJECT: ObjectCode = "MILO_ELF";

/** 서버에 저장된 값이 목록에 있으면 그 오브제, 없으면(처음 · 모르는 값 · PHOTO) undefined */
export const findObject = (code: string | null | undefined): ChristmasObject | undefined =>
  ALL_OBJECTS.find((o) => o.code === code);

/**
 * 편지 하나를 보여 줄 그림 (지도 핀 · C04 · A03).
 * 서버는 한 번 넣은 스티커 키를 비우지 못해서(PATCH 의 null = 그대로) 스티커가 있어도 오브제 값으로 정해요.
 * - PHOTO 이고 스티커 주소가 있으면 스티커
 * - 그 밖에는 고른 오브제 그림. 모르는 값 · 비어 있음 · 스티커 주소를 못 받음 → 기본 마일로
 */
/** 사진 스티커를 못 불러올 때 대신 보여 줄 기본 오브제 그림 */
export const DEFAULT_ART = findObject(DEFAULT_OBJECT)!.image;

export function envelopeArt(design: string | null | undefined, stickerUrl: string | null | undefined): string {
  if (design === PHOTO_DESIGN && stickerUrl) return stickerUrl;
  return (findObject(design) ?? findObject(DEFAULT_OBJECT)!).image;
}

/** 편지지-v2 종류: 그림과 같은 규칙(envelopeArt)으로 고른 오브제 · 사진 스티커 중 하나 */
export function letterPaper(design: string | null | undefined, stickerUrl: string | null | undefined): EnvelopeChoice {
  if (design === PHOTO_DESIGN && stickerUrl) return PHOTO_DESIGN;
  const o = findObject(design) ?? findObject(DEFAULT_OBJECT)!;
  return "paper" in o ? o.paper : o.code; // 마일로 옷은 예전 오브제의 테두리를 빌려 써요
}
