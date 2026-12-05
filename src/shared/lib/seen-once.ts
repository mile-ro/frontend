/**
 * 「한 번만 보여 주는 화면」 기록 (C05 0통 · C07 다 본 후 · C08 시즌 종료). 기기 저장소에 표시만 남겨요.
 * 저장소가 막힌 브라우저 · 인앱에서 지워진 경우엔 다시 한 번 보여요. 그래도 흐름이 막히지는 않아요.
 */
const key = (name: string) => `milero.seen.${name}`;

export function hasSeen(name: string): boolean {
  try {
    return localStorage.getItem(key(name)) === "1";
  } catch {
    return false;
  }
}

export function markSeen(name: string) {
  try {
    localStorage.setItem(key(name), "1");
  } catch {
    // 저장이 막혀도 이번 이동은 그대로 해요
  }
}

/** 마일맵마다 따로 기록해요 (관리 링크로 다른 마일맵을 열 수도 있어서) */
export const seenKeys = {
  emptyArrival: (milemapId: string) => `c05-empty.${milemapId}`,
  allRead: (milemapId: string) => `c07.${milemapId}`,
  seasonEnd: (milemapId: string) => `c08.${milemapId}`,
};
