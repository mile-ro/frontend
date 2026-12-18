import type { MiloOutfit } from "./milo-3d";

/**
 * B2 에서 고르는 3D 마일로 옷 (#102). 첫 칸(초록 옷 「마일로」)이 기본이에요. code 는 서버 envelopeDesign 에 그대로 저장돼요(서버는 ^[A-Za-z0-9_-]{1,30}$ 만 봐요).
 * 2D 그림(렌더 webp)은 #124 에서 걷어냈어요. 섬 · 무대 모두 3D 모형으로, 대체 그림은 픽셀 아이콘(shared/ui/PixelIcon)이에요
 * 편지지는 옷마다 따로 있어요(code 그대로, entities/letter/ui/LetterSheet)
 */
export const MILO_OUTFITS = [
  { code: "MILO_ELF", outfit: "elf", label: "마일로" },
  { code: "MILO_SANTA", outfit: "santa", label: "산타" },
  { code: "MILO_SNOWMAN", outfit: "snowman", label: "눈사람" },
  { code: "MILO_REINDEER", outfit: "reindeer", label: "루돌프" },
  { code: "MILO_BUNGEO", outfit: "bungeo", label: "붕어빵" },
] as const satisfies readonly { code: string; outfit: MiloOutfit; label: string }[];

/**
 * 예전 B2 오브제 (Figma 3293:50794). 이제 고르기에는 안 나오고, 이미 이 값으로 보낸 편지를 그릴 때만 써요.
 * paper: 이 편지를 보여 줄 새 편지지 · 섬 요정 옷(마일로 옷 code)
 */
const LEGACY_OBJECTS = [
  { code: "MILO", name: "마일로", paper: "MILO_ELF" },
  { code: "ENVELOPE", name: "봉투", paper: "MILO_SANTA" },
  { code: "BUNGEOPPANG", name: "붕어빵", paper: "MILO_BUNGEO" },
  { code: "TREE", name: "트리", paper: "MILO_SNOWMAN" },
  { code: "GIFT", name: "선물상자", paper: "MILO_REINDEER" },
] as const satisfies readonly { code: string; name: string; paper: MiloOutfitCode }[];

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

/** 편지지 종류 = 마일로 옷 다섯 중 하나(#106). 예전 오브제는 정해 둔 옷의 편지지, 사진 스티커 · 모르는 값은 기본 마일로 편지지 */
export function letterPaper(design: string | null | undefined): MiloOutfitCode {
  const o = findObject(design);
  if (!o) return DEFAULT_PAPER;
  return "paper" in o ? o.paper : o.code;
}

/** 편지를 들고 온 요정의 3D 옷 (섬 요정 · C05 오픈 섬). 편지지와 같은 옷이에요 */
export function outfitOf(design: string | null | undefined): MiloOutfit {
  const code = letterPaper(design);
  return MILO_OUTFITS.find((o) => o.code === code)?.outfit ?? "elf";
}
