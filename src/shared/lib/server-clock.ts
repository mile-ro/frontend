/**
 * 시각 비교의 기준은 백엔드 시계예요(기기 시계가 틀려도 같은 값).
 * http.ts 가 모든 응답의 Date 헤더로 오프셋을 맞추고, 화면은 serverNow() 만 써요. Date 헤더가 초 단위라 1초 안 오차는 허용해요.
 */
let offsetMs = 0;

export function syncServerClock(serverDate: string) {
  const t = Date.parse(serverDate);
  if (!Number.isNaN(t)) offsetMs = t - Date.now();
}

export const serverNow = () => Date.now() + offsetMs;
