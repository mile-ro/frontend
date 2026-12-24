import { detectInAppBrowser } from "./in-app-browser";

/**
 * 인앱 브라우저에서 기본 브라우저(크롬 · 사파리 등)로 여는 주소. 여는 방법을 모르는 앱이면 null → 링크 복사로 안내해요.
 * - 카톡: 카톡이 바깥 브라우저로 넘기는 주소(안드로이드 · 아이폰 같음)
 * - 그 밖의 안드로이드 앱(인스타 등): intent. 특정 브라우저를 정하지 않아서 크롬이 없는 폰도 기본 브라우저로 열려요
 * 앱이 막으면 아무 일도 안 일어나고, 웹에서는 그걸 알 수 없어요. 그래서 부르는 쪽은 복사 버튼을 늘 같이 보여 줘요
 */
export function otherBrowserUrl(url: string, ua: string): string | null {
  const app = detectInAppBrowser(ua);
  if (app === "kakaotalk") return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  if (app && /Android/i.test(ua)) {
    const { protocol, host, pathname, search } = new URL(url);
    return `intent://${host}${pathname}${search}#Intent;scheme=${protocol.slice(0, -1)};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  }
  return null;
}
