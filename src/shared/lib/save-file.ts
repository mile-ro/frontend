import { isInAppBrowser } from "./in-app-browser";
import { canShareFile } from "./story-card";

/**
 * 만든 파일을 기기에 저장해요.
 * - 아이폰 · 인앱: 공유창(사진에 저장 · 파일에 저장). 그 밖: 내려받기. 안드로이드 공유창에는 「파일에 저장」이 없어서 내려받기가 먼저예요
 * - again: 파일을 만드는 동안 시간이 지나 브라우저가 공유창을 막았어요. 만든 파일로 한 번 더 누르면 열려요
 * - blocked: 공유 · 내려받기가 다 막힌 인앱(안드로이드 인스타 등). 부르는 쪽이 다른 방법을 보여 줘요
 */
export type SaveResult = "shared" | "downloaded" | "cancelled" | "again" | "blocked";

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export async function saveFile(file: File): Promise<SaveResult> {
  const inApp = isInAppBrowser();
  if ((inApp || isIos()) && canShareFile(file)) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return "cancelled";
      if (name === "NotAllowedError") return "again";
      if (name === "InvalidStateError") return "cancelled"; // 공유창이 이미 떠 있어요
    }
  }
  if (inApp) return "blocked";
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // 바로 지우면 내려받기가 끊기는 브라우저가 있어요
  return "downloaded";
}
