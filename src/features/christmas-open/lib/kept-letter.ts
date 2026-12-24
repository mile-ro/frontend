import type { OpenedLetter } from "@/entities/letter/model";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { letterPaper, type MiloOutfitCode } from "@/seasons/christmas/objects";

/** 편지 저장(그림 한 장 · HTML 파일)이 같이 쓰는 편지지 색. 값은 theme.css 토큰 이름이고 LetterSheet.module.css 와 같은 짝이에요 */
export const PAPER_TOKENS: Record<MiloOutfitCode, { frame: string; stitch: string; sheet: string; rule: string; stamp: string }> = {
  MILO_ELF: { frame: "--paper-elf", stitch: "--gold", sheet: "--paper-cream", rule: "--paper-rule-green", stamp: "--paper-elf" },
  MILO_SANTA: { frame: "--paper-santa", stitch: "--snow", sheet: "--paper-cream", rule: "--paper-rule-red", stamp: "--paper-santa" },
  MILO_SNOWMAN: { frame: "--paper-snow", stitch: "--snow", sheet: "--paper-ice", rule: "--paper-rule-blue", stamp: "--paper-snow-ink" },
  MILO_REINDEER: { frame: "--paper-reindeer", stitch: "--paper-kraft", sheet: "--paper-kraft", rule: "--paper-rule-brown", stamp: "--paper-reindeer" },
  MILO_BUNGEO: { frame: "--paper-bungeo", stitch: "--paper-bungeo-deep", sheet: "--paper-cream", rule: "--paper-rule-brown", stamp: "--paper-bungeo-deep" },
};

/** 저장할 편지 한 통 */
export type KeptLetter = {
  paper: MiloOutfitCode;
  to: string;
  from: string;
  content: string;
  region: string;
  date: string; // 「12월 3일에 보냈어요」. 모르면 빈 글자
  hasPhoto: boolean;
};

export const keptLetter = (l: OpenedLetter): KeptLetter => ({
  paper: letterPaper(l.envelopeDesign),
  to: l.recipientName,
  from: l.senderNickname,
  content: l.content ?? "",
  region: l.departureSigunguCode ? regionLabel(l.departureSigunguCode) : "",
  date: sentOn(l.departedAt),
  hasPhoto: !!l.photo,
});

export function sentOn(departedAt: string | null): string {
  const t = departedAt ? Date.parse(departedAt) : NaN;
  if (Number.isNaN(t)) return "";
  return `${new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(t)}에 보냈어요`;
}

/** 파일 이름에 못 쓰는 글자를 빼요 (닉네임은 아무 글자나 쓸 수 있어요) */
export const fileName = (parts: string[], ext: string) =>
  `${parts.map((p) => p.replace(/[\\/:*?"<>|\p{C}]/gu, "").trim()).filter(Boolean).join("-").slice(0, 60).replace(/[. ]+$/, "")}.${ext}`;
