/**
 * 붙여넣은 글에서 관리 링크 토큰만 꺼내요.
 * - 링크 전체(https://…/m/토큰?…) · 「milero.kr/m/토큰」 · 토큰만 붙여넣은 것 모두 받아요
 * - 토큰은 화면에 되돌려 보여 주지 않고 GA · 콘솔 · 브라우저 저장소에도 넣지 않아요
 */
export function extractManageToken(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const inPath = /\/m\/([^/?#\s]+)/.exec(text);
  if (inPath) return decodeURIComponent(inPath[1]);
  return /^[^\s/?#]+$/.test(text) ? text : null; // 공백 · 슬래시가 섞인 글은 토큰이 아니에요
}
