/**
 * GA 이벤트 명세. 새 이벤트는 여기에 먼저 추가하고 `track()`으로만 보내요.
 *
 * 파라미터 값은 숫자·불리언·정해진 문자열·시도 코드만 돼요(자유 문자열 금지).
 * 그래서 관리 링크(manageUrl)·URL 토큰·닉네임·편지 본문·지역 이름은 타입에서 막혀요.
 */

/** 시도 단위 코드(시군구 코드 앞 2자리). 지역 이름은 보내지 않아요 */
export type SidoCode = string & { readonly __brand: "SidoCode" };
export const sidoOf = (sigunguCode: string) => sigunguCode.slice(0, 2) as SidoCode;

// story_link: 인스타 단계 ① 링크 복사, story_card: 카드 공유창 · 내려받기, story_capture: 크게 보기로 캡처(공유가 안 되는 인앱)
// share_sheet: 카카오 SDK 대신 기기 공유창으로 링크 보내기
type Method = "kakao" | "copy" | "story_link" | "story_card" | "story_video" | "story_capture" | "share_sheet";
type Param = boolean | number | SidoCode | Method;

export interface AnalyticsEvents {
  // 주인
  map_create_start: Record<string, never>;
  map_create_done: { sido: SidoCode };
  share_link_share: { method: Method };
  manage_link_copy: { method: Method };
  manage_recover: { ok: boolean };
  // 방문자
  visit_map: { is_owner: boolean };
  // 섬 BGM 켜기/끄기 (주인 · 방문자 모두)
  bgm_toggle: { on: boolean };
  letter_start: Record<string, never>;
  letter_sent: { sticker_count: number; has_photo: boolean };
  // 12/25
  open_view: { letter_count: number };
  letter_open: Record<string, never>;
  open_all_read: Record<string, never>;
  story_share: { method: Method };
}

// 모든 이벤트의 파라미터가 Param 이어야 해요 (어기면 타입 에러)
type Check = { [K in keyof AnalyticsEvents]: Record<keyof AnalyticsEvents[K], Param> };
export type _EnsureParams = AnalyticsEvents extends Check ? true : never;

/** 모든 이벤트에 붙는 공통 파라미터 */
export type CommonParams = {
  season: "christmas";
  entry_from: "landing" | "visitor" | "manage" | "other";
  in_app: boolean;
};
