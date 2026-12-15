import type { MiloOutfit } from "./milo-3d";

/**
 * B2 에서 고르는 3D 마일로 옷 (#102). 첫 칸(초록 옷 「마일로」)이 기본이에요. code 는 서버 envelopeDesign 에 그대로 저장돼요(서버는 ^[A-Za-z0-9_-]{1,30}$ 만 봐요).
 * image: 같은 3D 모형을 렌더한 2D 그림(투명 512 webp). 지도 핀 · 편지지 · 봉인 화면에 써요
 * faceAt: 2D 그림의 얼굴 자리(가운데 x · y · 가로 폭, 그림 크기 비율). 사진 얼굴(#110)을 3D 없이 얹을 때 써요
 * 편지지는 옷마다 따로 있어요(code 그대로, entities/letter/ui/LetterSheet)
 */
export const MILO_OUTFITS = [
  { code: "MILO_ELF", outfit: "elf", label: "마일로", image: "/seasons/christmas/objects/milo-elf.webp", faceAt: [0.5, 0.547, 0.334] },
  { code: "MILO_SANTA", outfit: "santa", label: "산타", image: "/seasons/christmas/objects/milo-santa.webp", faceAt: [0.5, 0.552, 0.347] },
  { code: "MILO_SNOWMAN", outfit: "snowman", label: "눈사람", image: "/seasons/christmas/objects/milo-snowman.webp", faceAt: [0.5, 0.516, 0.386] },
  { code: "MILO_REINDEER", outfit: "reindeer", label: "루돌프", image: "/seasons/christmas/objects/milo-reindeer.webp", faceAt: [0.5, 0.522, 0.381] },
  { code: "MILO_BUNGEO", outfit: "bungeo", label: "붕어빵", image: "/seasons/christmas/objects/milo-bungeo.webp", faceAt: [0.474, 0.449, 0.391] },
] as const satisfies readonly { code: string; outfit: MiloOutfit; label: string; image: string; faceAt: readonly [number, number, number] }[];

/**
 * 예전 B2 오브제 (Figma 3293:50794). 이제 고르기에는 안 나오고, 이미 이 값으로 보낸 편지를 그릴 때만 써요.
 * image: Figma 의 3D 그림 원본(투명, 512×512 webp). paper: 이 편지를 보여 줄 새 편지지(마일로 옷 code)
 */
const LEGACY_OBJECTS = [
  { code: "MILO", name: "마일로", image: "/seasons/christmas/objects/milo.webp", paper: "MILO_ELF" },
  { code: "ENVELOPE", name: "봉투", image: "/seasons/christmas/objects/envelope.webp", paper: "MILO_SANTA" },
  { code: "BUNGEOPPANG", name: "붕어빵", image: "/seasons/christmas/objects/bungeoppang.webp", paper: "MILO_BUNGEO" },
  { code: "TREE", name: "트리", image: "/seasons/christmas/objects/tree.webp", paper: "MILO_SNOWMAN" },
  { code: "GIFT", name: "선물상자", image: "/seasons/christmas/objects/gift.webp", paper: "MILO_REINDEER" },
] as const satisfies readonly { code: string; name: string; image: string; paper: MiloOutfitCode }[];

const ALL_OBJECTS = [...MILO_OUTFITS, ...LEGACY_OBJECTS];
export type ChristmasObject = (typeof ALL_OBJECTS)[number];
export type ObjectCode = ChristmasObject["code"];
export type MiloOutfitObject = (typeof MILO_OUTFITS)[number];
export type MiloOutfitCode = MiloOutfitObject["code"];
const DEFAULT_PAPER: MiloOutfitCode = "MILO_ELF";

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

/** 편지지 종류 = 마일로 옷 다섯 중 하나(#106). 예전 오브제는 정해 둔 옷의 편지지, 사진 스티커 · 모르는 값은 기본 마일로 편지지 */
export function letterPaper(design: string | null | undefined): MiloOutfitCode {
  const o = findObject(design);
  if (!o) return DEFAULT_PAPER;
  return "paper" in o ? o.paper : o.code;
}
