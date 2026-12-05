import { publicEnv } from "@/shared/config/public-env";

/**
 * 카카오 JS SDK 공유 (로그인 없음). 공유창에서 「나와의 채팅」을 고르면 나에게 보내져요.
 * 키가 없거나 SDK 가 안 불렸거나 공유창을 못 띄우면 false → 부르는 쪽이 링크 복사로 대신해요.
 */
type KakaoSdk = { isInitialized(): boolean; init(key: string): void; Share: { sendDefault(options: object): void } };
declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

export const KAKAO_SDK_SRC = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js";
export const kakaoEnabled = () => Boolean(publicEnv.kakaoJsKey);

export function sendToKakao(url: string, text: string): boolean {
  const kakao = typeof window === "undefined" ? undefined : window.Kakao;
  if (!kakao || !publicEnv.kakaoJsKey) return false;
  try {
    if (!kakao.isInitialized()) kakao.init(publicEnv.kakaoJsKey);
    kakao.Share.sendDefault({ objectType: "text", text, link: { mobileWebUrl: url, webUrl: url } });
    return true;
  } catch {
    return false;
  }
}
