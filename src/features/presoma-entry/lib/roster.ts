import { PLACES, type SeatCode } from "@/entities/presoma/model";
import { publicEnv } from "@/shared/config/public-env";

/**
 * 명부 형식: 명부용 섬에 봉인한 편지의 envelopeDesign = 자리 코드 3자 + "_" + 섬 UUID 의 base64url 22자 (총 26자).
 * base64url 에도 "_" 가 들어가서 구분자로 나누지 않고 자리로 잘라요.
 */
const SEATS = new Set<string>(PLACES.flatMap((p) => p.seats.map((s) => s.code)));
const FORMAT = /^.{3}_[A-Za-z0-9_-]{22}$/;

export function encodeRosterEntry(seat: SeatCode, milemapId: string) {
  const bytes = milemapId.replaceAll("-", "").match(/../g)!.map((h) => String.fromCharCode(parseInt(h, 16)));
  return `${seat}_${btoa(bytes.join("")).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")}`;
}

function decode(entry: string): [SeatCode, string] | null {
  const seat = entry.slice(0, 3);
  if (!FORMAT.test(entry) || !SEATS.has(seat)) return null;
  const hex = Array.from(atob(entry.slice(4).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  return [seat as SeatCode, hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")];
}

/** 자리 → 그 사람의 섬 ID. 같은 자리가 두 번 등록되면 먼저 봉인한 편지를 써요 */
export function parseRoster(pins: { envelopeDesign: string | null; departedAt: string | null }[]) {
  const roster = new Map<SeatCode, string>();
  const time = (d: string | null) => (d ? Date.parse(d) : Infinity);
  for (const pin of [...pins].sort((a, b) => time(a.departedAt) - time(b.departedAt))) {
    const entry = pin.envelopeDesign ? decode(pin.envelopeDesign) : null;
    if (entry && !roster.has(entry[0])) roster.set(...entry);
  }
  roster.set("rv0", publicEnv.presomaReviewId); // 후기 부스는 명부에 등록하지 않고 늘 열려 있어요
  return roster;
}
