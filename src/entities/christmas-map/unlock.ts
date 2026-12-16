import { findSigungu } from "@/entities/sigungu/lib/regions";

/** 랜드마크 4종(0~3)이 열리는 "편지를 받은 서로 다른 시 · 군" 수 */
export const UNLOCK_AT = [1, 3, 5, 10] as const;

// 앞 2자리가 시·도. 특별시 · 광역시는 구를 모두 합쳐 시 하나로 센다 (12 는 광주와 전남이 한 코드라 광주 5개 구 12200~12399 만)
const METRO = new Set(["11", "26", "27", "28", "30", "31", "36"]);

/** 시 단위 키. 서울 25개 구 → 서울 1곳, 수원시 4개 구 → 수원시 1곳, 광역시 소속 군을 포함한 그 밖의 시 · 군은 각각 1곳 */
export function cityKey(code: string): string {
  const sido = code.slice(0, 2);
  const name = findSigungu(code)?.name ?? "";
  // 광역시 안의 군(강화군 · 기장군 · 달성군 등)은 구가 아니라 독립된 군이라 따로 센다
  if (name.endsWith("군")) return code;
  if (METRO.has(sido)) return sido;
  if (sido === "12" && code >= "12200" && code < "12400") return "광주";
  const city = findSigungu(code)?.name.match(/^(.+시).+구$/)?.[1]; // "수원시장안구" → "수원시"
  return city ?? code;
}

/** 편지가 온 시군구 코드들에서 받은 서로 다른 시 · 군의 수 */
export const cityCount = (codes: string[]) => new Set(codes.map(cityKey)).size;

/** 랜드마크 종류(0~3)가 열렸는지 */
export const isUnlocked = (kind: number, cities: number) => cities >= UNLOCK_AT[kind];

/**
 * 마일스톤(예전 이름 「해금 점수」). 서버가 센 값(unlockScore)을 쓰고, 구서버라 없으면 편지가 온 시 · 군 수로 대신 세요.
 * 서로 다른 시 · 군에서 편지를 받을 때마다 1, 한 시 · 군에서 서로 다른 10명이 보내면 1 더해요(서버 기준)
 */
export function milestoneOf(map: { unlockScore?: number; pins: { departureSigunguCode: string | null }[]; ownerSigunguCode: string }) {
  return map.unlockScore ?? cityCount(map.pins.map((p) => p.departureSigunguCode ?? map.ownerSigunguCode));
}
