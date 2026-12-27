import type { SeatCode } from "./model";

/**
 * 프리소마 편지 규칙(#221). 화면 표시용이고, 열 수 있는지 · 보낼 수 있는지는 서버가 정해요.
 * 오픈 시각은 서버 MAP_OPENS_AT(개발 서버)과 같은 값이에요. 크리스마스 OPENS_AT(12/25)은 그대로 둬요
 */
export const PRESOMA_OPENS_AT = Date.parse("2026-12-29T00:00:00+09:00");

/** 멘토님 · 운영진에게는 한 줄만 써요(화면에서만 막아요. 서버 제한은 1,000자) */
export const isOneLine = (seat: SeatCode) => seat.startsWith("mt") || seat.startsWith("st");
export const letterMax = (seat: SeatCode) => (isOneLine(seat) ? 60 : 1000);

/** 봉투를 눌렀을 때: 오픈 전 다른 사람 = 쓰기(이미 보냈으면 안내), 오픈 후 내 캐릭터 = 읽기, 그 밖 = 안내 */
export type EnvelopeAction = { kind: "write" } | { kind: "read" } | { kind: "notice"; message: string };

export function envelopeAction({ mine, opened, name, countdown }: { mine: boolean; opened: boolean; name: string; countdown: string }): EnvelopeAction {
  if (mine) return opened ? { kind: "read" } : { kind: "notice", message: `편지가 열리기까지 ${countdown}` };
  return opened ? { kind: "notice", message: `편지는 ${name}님만 열어볼 수 있어요` } : { kind: "write" };
}

export const ALREADY_SENT = "이미 편지를 보냈어요";
