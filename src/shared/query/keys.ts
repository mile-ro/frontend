/** 쿼리 키는 여기 한 곳에서만 만들어요 */
export const queryKeys = {
  me: ["me"] as const,
  /** 만들기 응답의 관리 링크 원본. 메모리(쿼리 캐시)에만 두고 C00 시트가 꺼내 써요. 브라우저 저장소에 넣지 않아요 */
  pendingManageLink: ["manage-link", "pending"] as const,
};
