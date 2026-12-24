/**
 * 이 화면에 들어올 때 쓴 관리 링크 토큰. 저장이 막힌 인앱에서 다른 브라우저로 내 마일섬을 그대로 넘길 때만 써요.
 * 주소에서는 바로 지우니까, 넘길 때 쓸 원본이 여기밖에 없어요. 메모리에만 두고 브라우저 저장소에는 넣지 않아요
 * (새로고침하거나 쿠키로만 들어오면 없어요 → 카톡의 관리 링크로 다시 들어오라고 안내해요).
 */
let held: { milemapId: string; token: string } | null = null;

export const holdToken = (milemapId: string, token: string) => { held = { milemapId, token }; };

/** 지금 보는 마일섬의 관리 링크. 없으면 null */
export const heldManageUrl = (milemapId: string): string | null =>
  held?.milemapId === milemapId ? `${window.location.origin}/m/${encodeURIComponent(held.token)}` : null;
