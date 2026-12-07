/**
 * 붙여넣은 글에서 관리 링크 토큰만 꺼내요.
 * - 링크 전체(https://…/m/토큰?…) · 「milero.kr/m/토큰」 · 토큰만 붙여넣은 것 · 카톡 글 속 링크(앞뒤 문장, 끝 마침표·한글) 모두 받아요
 * - 서버 토큰은 43자 [A-Za-z0-9_-] 지만 서버는 형식을 검사하지 않아요(없거나 무효면 404). 그래서 43자가 아니어도
 *   [A-Za-z0-9_-]+ 면 서버에 보내 봐요(길이가 다른 옛 토큰이 있어도 막지 않으려고. 틀린 토큰은 어차피 404 로 안내해요)
 * - 친구용 공유 링크(/c/…)는 따로 알려 줘요
 * - 토큰은 화면에 되돌려 보여 주지 않고 GA · 콘솔 · 브라우저 저장소에도 넣지 않아요
 */
export type ManageTokenResult =
  | { ok: true; token: string }
  | { ok: false; reason: "empty" | "share-link" | "invalid" };

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s; // 잘못된 % 는 그대로 두고 아래에서 걸러요
  }
};

export function extractManageToken(input: string): ManageTokenResult {
  const text = input.trim();
  if (!text) return { ok: false, reason: "empty" };
  // 링크가 여러 개면 마지막 것을 써요(새로 받으면 옛 링크가 무효라, 대화에서는 나중 것이 최신이에요)
  const inPath = [...text.matchAll(/\/m\/([^/?#\s]+)/g)].at(-1);
  if (inPath) {
    const token = /^[A-Za-z0-9_-]+/.exec(safeDecode(inPath[1]))?.[0]; // 뒤에 붙은 마침표 · 한글은 버려요
    return token ? { ok: true, token } : { ok: false, reason: "invalid" };
  }
  if (/\/c\/[^/?#\s]+/.test(text)) return { ok: false, reason: "share-link" };
  // 토큰만 붙여넣은 경우: 끝의 마침표 · 한글만 버려요 (「milero.kr」처럼 중간에 토큰 글자가 또 나오면 토큰이 아니에요)
  const bare = /^([A-Za-z0-9_-]+)[^A-Za-z0-9_\s/?#-]*$/.exec(safeDecode(text));
  return bare ? { ok: true, token: bare[1] } : { ok: false, reason: "invalid" };
}
