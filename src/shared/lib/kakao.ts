import { LINK_PREVIEW_IMAGE } from "@/shared/config/link-preview";
import { publicEnv } from "@/shared/config/public-env";

/**
 * 카카오 JS SDK 공유 (로그인 없음). 카톡 공유창에서 채팅방을 골라 보내요(「나와의 채팅」이면 나에게).
 * 관리 링크(나에게 보내기) · 공유 링크(친구 채팅방)가 같이 써요. 키가 없거나 SDK 가 안 불렸거나 공유창을 못 띄우면 false → 부르는 쪽이 링크 복사로 대신해요.
 */
type KakaoSdk = { isInitialized(): boolean; init(key: string): void; Share: { sendDefault(options: object): void } };
declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

export const KAKAO_SDK_SRC = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js";
export const kakaoEnabled = () => Boolean(publicEnv.kakaoJsKey);

/** 관리 링크: 글만 보내요. 친구에게 보내는 카드와 헷갈리지 않게 그림을 넣지 않아요 */
export const sendToKakao = (url: string, text: string) =>
  share({ objectType: "text", text, link: { mobileWebUrl: url, webUrl: url } });

/** 공유 링크: 그림 카드로 보내요. 그림은 카카오 서버가 받아 가서 localhost 에서는 안 보여요 */
export function sendCardToKakao(url: string, card: { title: string; description: string; button: string }): boolean {
  const link = { mobileWebUrl: url, webUrl: url };
  const { url: image, width: imageWidth, height: imageHeight } = LINK_PREVIEW_IMAGE;
  return share({
    objectType: "feed",
    content: { title: card.title, description: card.description, imageUrl: new URL(image, location.origin).href, imageWidth, imageHeight, link },
    buttons: [{ title: card.button, link }],
  });
}

function share(options: object): boolean {
  const kakao = typeof window === "undefined" ? undefined : window.Kakao;
  if (!kakao || !publicEnv.kakaoJsKey) return false;
  try {
    if (!kakao.isInitialized()) kakao.init(publicEnv.kakaoJsKey);
    kakao.Share.sendDefault(options);
    return true;
  } catch {
    return false;
  }
}
