/** 쿼리 키는 여기 한 곳에서만 만들어요 */
export const queryKeys = {
  milemap: (milemapId: string) => ["milemap", milemapId] as const, // GET 마일맵 보기. 봉인 · 개봉 뒤 invalidate
  letter: (letterId: number) => ["letter", letterId] as const, // GET 편지 하나 보기 (내가 쓰는 편지)
  openedLetter: (letterId: number) => ["letter", letterId, "open"] as const, // POST …/open 결과 (12/25, 주인)
  me: ["me"] as const,
};
