import type { MapPin } from "@/entities/christmas-map/model";

/**
 * A8 편지 도착 팝업에서 「이미 본 편지」 기록. 마일맵마다 지금까지 본 편지 중 가장 늦은 departedAt 을 기기에 남겨요.
 * - 새 편지 = 이 표시보다 늦게 떠난 편지. 표시가 없으면(첫 방문 · 다른 기기 · 저장소 삭제) 지금 있는 편지가 모두 새 편지예요
 * - 팝업을 닫을 때 지금 지도에 있는 편지 중 가장 늦은 시각으로 표시해요. 그래서 같은 편지로는 다시 뜨지 않아요
 * - 저장소가 막힌 인앱 브라우저에서도 이번 방문 동안은 다시 안 뜨게 메모리에도 남겨요
 * 비교는 편지끼리의 시각이라 서버 시각(serverNow)이 필요 없어요.
 */
const key = (milemapId: string) => `milero.arrival.${milemapId}`;
const memory = new Map<string, number>();

function readMark(milemapId: string): number | null {
  const inMemory = memory.get(milemapId);
  try {
    const stored = Number(localStorage.getItem(key(milemapId)) ?? NaN);
    if (Number.isFinite(stored)) return Math.max(stored, inMemory ?? stored);
  } catch {
    // 저장소가 막혔어요. 메모리 기록만 봐요
  }
  return inMemory ?? null;
}

const timeOf = (pin: MapPin) => (pin.departedAt ? Date.parse(pin.departedAt) : NaN);

export type Arrival = { first: MapPin; others: number; total: number };

/** 아직 안 본 편지. 없으면 null. first 는 가장 먼저 도착한 편지, others 는 그 외 보낸 사람 수(닉네임 기준) */
export function findArrival(milemapId: string, pins: MapPin[]): Arrival | null {
  const mark = readMark(milemapId);
  const fresh = pins
    .filter((p) => Number.isFinite(timeOf(p)) && (mark === null || timeOf(p) > mark))
    .sort((a, b) => timeOf(a) - timeOf(b));
  if (fresh.length === 0) return null;
  const first = fresh[0];
  const senders = new Set(fresh.map((p) => p.senderNickname));
  senders.delete(first.senderNickname);
  return { first, others: senders.size, total: fresh.length };
}

/** 지금 지도에 있는 편지를 모두 본 것으로 남겨요 */
export function markArrivalSeen(milemapId: string, pins: MapPin[]) {
  const latest = Math.max(...pins.map(timeOf).filter(Number.isFinite));
  if (!Number.isFinite(latest)) return;
  memory.set(milemapId, Math.max(latest, memory.get(milemapId) ?? latest));
  try {
    localStorage.setItem(key(milemapId), String(memory.get(milemapId)));
  } catch {
    // 저장이 막혀도 메모리 기록으로 이번 방문은 다시 안 떠요
  }
}

/** 이/가. 받침이 있으면 「이」. 숫자로 끝나면 읽는 소리로 (산타 3 → 산타 3이) */
export function subjectJosa(word: string): "이" | "가" {
  const last = word.trim().slice(-1);
  if (/[0-9]/.test(last)) return "013678".includes(last) ? "이" : "가";
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return "가";
  return code % 28 === 0 ? "가" : "이";
}
