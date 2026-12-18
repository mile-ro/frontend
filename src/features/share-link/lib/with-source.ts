/** 공유 링크를 내보낸 버튼. 받은 친구가 들어오면 GA 가 이 값으로 유입을 나눠요 */
export type ShareSource = "kakao" | "instagram" | "copy" | "share_sheet";

/**
 * 공유 링크에 `utm_source` 를 붙여요. 원래 있던 쿼리(`?from=story`)와 해시는 그대로 둬요.
 * 공유 링크(`/c/…`)에만 써요. 관리 링크(`/m/<토큰>`)에는 붙이지 않아요
 */
export function withSource(shareUrl: string, source: ShareSource): string {
  try {
    const url = new URL(shareUrl);
    url.searchParams.set("utm_source", source);
    return url.toString();
  } catch {
    return shareUrl; // 주소를 못 읽으면 그대로 공유해요
  }
}
