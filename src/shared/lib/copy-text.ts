/**
 * 클립보드 복사. 인앱 브라우저(인스타 · 카톡)에서 navigator.clipboard 가 막히면 execCommand 로 한 번 더.
 * 둘 다 안 되면 false → 화면이 「링크를 길게 눌러 복사」로 안내해요 (LinkBox 는 user-select: all).
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
      ta.style.cssText = "position:fixed;top:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
