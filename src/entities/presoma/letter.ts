import type { SeatCode } from "./model";

/**
 * 프리소마 편지 규칙(#221). 화면 표시용이고, 열 수 있는지 · 보낼 수 있는지는 서버가 정해요.
 * 오픈 시각은 서버 MAP_OPENS_AT(개발 서버)과 같은 값이에요. 크리스마스 OPENS_AT(12/25)은 그대로 둬요
 */
export const PRESOMA_OPENS_AT = Date.parse("2026-12-29T00:00:00+09:00");

/** 멘토님 · 운영진 · 후기 부스에는 한 줄만 써요(화면에서만 막아요. 서버 제한은 1,000자) */
export const isOneLine = (seat: SeatCode) => seat.startsWith("mt") || seat.startsWith("st") || seat.startsWith("rv");
export const letterMax = (seat: SeatCode) => (isOneLine(seat) ? 60 : 1000);

/** 봉투를 눌렀을 때: 오픈 전 다른 사람 = 쓰기(이미 보냈으면 안내), 오픈 후 내 캐릭터 = 읽기, 그 밖 = 안내 */
export type EnvelopeAction = { kind: "write" } | { kind: "read" } | { kind: "notice"; message: string };

export function envelopeAction({ mine, opened, name, left }: { mine: boolean; opened: boolean; name: string; left: number }): EnvelopeAction {
  if (mine) return opened ? { kind: "read" } : { kind: "notice", message: `${leftText(left)} 뒤에 열려요` };
  return opened ? { kind: "notice", message: `편지는 ${name}님만 열어볼 수 있어요` } : { kind: "write" };
}

/** 남은 ms → 「1일 3시간」 · 「8시간 29분」 · 「12분」 · 「1분」(1분 안쪽도 1분). 토스트에 읽기 쉽게 */
export function leftText(ms: number) {
  const m = Math.max(1, Math.ceil(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
  if (d) return h ? `${d}일 ${h}시간` : `${d}일`;
  if (h) return min ? `${h}시간 ${min}분` : `${h}시간`;
  return `${min}분`;
}

export const ALREADY_SENT = "이미 편지를 보냈어요";
