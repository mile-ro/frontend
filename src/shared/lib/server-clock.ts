/**
 * 시각 비교의 기준은 백엔드 시계예요(기기 시계가 틀려도 같은 값).
 * http.ts 가 모든 응답의 Date 헤더로 오프셋을 맞추고, 화면은 serverNow() 만 써요. Date 헤더가 초 단위라 1초 안 오차는 허용해요.
 * - 지금 추정과 5분 넘게 다른 Date 는 무시해요(캐시에서 나온 오래된 응답 등). 맨 처음 한 번은 기기 시계가 틀린 경우라 그대로 받아요
 * - serverNow() 는 거꾸로 가지 않아요(초 단위 Date 로 맞추다 생기는 뒷걸음 방지)
 */
const MAX_DRIFT_MS = 5 * 60_000;
let offsetMs = 0;
let synced = false;
let last = -Infinity;

export function syncServerClock(serverDate: string) {
  const t = Date.parse(serverDate);
  if (Number.isNaN(t)) return;
  if (synced && Math.abs(t - serverNow()) > MAX_DRIFT_MS) return;
  offsetMs = t - Date.now();
  // 첫 보정 전에 불린 serverNow() 가 기기 시계로 올려 둔 값이 보정을 막지 않게 해요
  if (!synced) last = -Infinity;
  synced = true;
}

export const serverNow = () => (last = Math.max(last, Date.now() + offsetMs));
