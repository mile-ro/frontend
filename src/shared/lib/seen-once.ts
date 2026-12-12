/**
 * 「한 번만 보여 주는 화면」 기록 (C05 0통 · C07 다 본 후 · C08 시즌 종료). 기기 저장소에 표시만 남겨요.
 * 저장소가 막힌 브라우저(인앱 · 사생활 보호)에서도 갇히지 않게 메모리에도 같이 남겨요.
 * 그래서 이번 방문 동안은 다시 안 뜨고, 새로 열면 한 번 더 보여요.
 */
const key = (name: string) => `milero.seen.${name}`;
const seenThisVisit = new Set<string>(); // 페이지를 새로 열기 전까지 (화면 이동은 그대로 남아요)

export function hasSeen(name: string): boolean {
  if (seenThisVisit.has(name)) return true;
  try {
    return localStorage.getItem(key(name)) === "1";
  } catch {
    return false;
  }
}

export function markSeen(name: string) {
  seenThisVisit.add(name);
  try {
    localStorage.setItem(key(name), "1");
  } catch {
    // 저장이 막혀도 메모리 기록으로 이번 방문은 지도로 가요
  }
}

/** 마일섬마다 따로 기록해요 (관리 링크로 다른 마일섬을 열 수도 있어서) */
export const seenKeys = {
  emptyArrival: (milemapId: string) => `c05-empty.${milemapId}`,
  allRead: (milemapId: string) => `c07.${milemapId}`,
  seasonEnd: (milemapId: string) => `c08.${milemapId}`,
};
