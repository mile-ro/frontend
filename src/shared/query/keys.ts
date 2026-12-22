/** 쿼리 키는 여기 한 곳에서만 만들어요 */
export const queryKeys = {
  milemap: (milemapId: string) => ["milemap", milemapId] as const, // GET 마일섬 보기. 봉인 · 개봉 뒤 invalidate
  milemaps: ["milemap"] as const, // 마일섬 전부 (핀 스티커 주소가 만료되면 다시 받기)
  letter: (letterId: number) => ["letter", letterId] as const, // GET 편지 하나 보기 (내가 쓰는 편지)
  letterDraft: (milemapId: string) => ["letter-draft", milemapId] as const, // C02 이 마일섬에 쓰는 초안 (만들기 · 이어 쓰기)
  openedLetter: (letterId: number) => ["letter", letterId, "open"] as const, // POST …/open 결과 (12/25, 주인)
  landmarks: (milemapId: string) => ["landmarks", milemapId] as const, // 3D 지도 랜드마크 배치 (주인)
  me: ["me"] as const,
  writerCount: ["stats", "writers"] as const, // 편지를 봉인한 사람 수 (스토리 카드)
  /** 만들기 응답의 관리 링크 원본. 메모리(쿼리 캐시)에만 두고 C00 시트가 꺼내 써요. 브라우저 저장소에 넣지 않아요 */
  pendingManageLink: ["manage-link", "pending"] as const,
};
