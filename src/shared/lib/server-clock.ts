/**
 * 시각 비교의 기준은 백엔드 시계예요(기기 시계가 틀려도 같은 값).
 * http.ts 가 모든 응답의 Date 헤더로 오프셋을 맞추고, 화면은 serverNow() 만 써요. Date 헤더가 초 단위라 1초 안 오차는 허용해요.
 * - 지금 추정과 5분 넘게 다른 Date 는 무시해요(캐시에서 나온 오래된 응답 등). 맨 처음 한 번은 기기 시계가 틀린 경우라 그대로 받아요
 * - 추정은 두 가지로 해요: 기기 시계(Date.now)와 단조 시계(performance.now). 둘 중 하나라도 5분 안이면 받아요.
 *   앱을 연 뒤 기기 시계를 바꿔도(단조 시계는 그대로) 계속 맞추고, 기기가 잠들었다 깨도(기기 시계는 그대로) 맞춰요
 * - serverNow() 는 거꾸로 가지 않아요(초 단위 Date 로 맞추다 생기는 뒷걸음 방지)
 */
const MAX_DRIFT_MS = 5 * 60_000;
const BACKSTEP_MS = 2000;
let offsetMs = 0;
let synced = false;
let last = -Infinity;
let mono: { server: number; perf: number } | null = null; // 마지막 보정 때의 서버 시각 · performance.now

export function syncServerClock(serverDate: string) {
  const t = Date.parse(serverDate);
  if (Number.isNaN(t)) return;
  if (synced && mono && Math.abs(t - (Date.now() + offsetMs)) > MAX_DRIFT_MS && Math.abs(t - (mono.server + performance.now() - mono.perf)) > MAX_DRIFT_MS) return;
  offsetMs = t - Date.now();
  mono = { server: t, perf: performance.now() };
  if (last - (Date.now() + offsetMs) > BACKSTEP_MS) last = -Infinity; // 기기 시계가 앞서 있다 바로잡힌 큰 뒷걸음은 따라가요(1초 안 흔들림만 막아요)
  // 첫 보정 전에 불린 serverNow() 가 기기 시계로 올려 둔 값이 보정을 막지 않게 해요
  if (!synced) last = -Infinity;
  synced = true;
}

export const serverNow = () => (last = Math.max(last, Date.now() + offsetMs));
