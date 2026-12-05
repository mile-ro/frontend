import { findSigungu } from "./regions";

const EARTH_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** 두 시군구 대표 지점 사이 직선거리(km, 반올림). 모르는 코드면 null */
export function distanceKm(from: string, to: string): number | null {
  const a = findSigungu(from);
  const b = findSigungu(to);
  if (!a || !b) return null;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_KM * Math.asin(Math.sqrt(h)));
}

/** 여러 출발지 중 home 에서 가장 먼 곳. C05 「가장 먼 편지는 ○○에서 Nkm」 */
export function farthestFrom(home: string, codes: (string | null)[]): { code: string; km: number } | null {
  let best: { code: string; km: number } | null = null;
  for (const code of codes) {
    if (!code) continue;
    const km = distanceKm(home, code);
    if (km !== null && (!best || km > best.km)) best = { code, km };
  }
  return best;
}
