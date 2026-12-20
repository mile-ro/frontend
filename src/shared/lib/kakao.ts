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

/**
 * 관리 링크를 카톡으로 보내는 문구 (#178). 공유 링크와 헷갈려 친구 채팅방에 보내는 일이 있어서
 * - 버튼: 공유창에서 고를 방 이름(「나와의 채팅」)을 그대로 넣어요
 * - 경고: 버튼 바로 위에 「친구에게 보내면 내 편지를 열 수 있어요」
 * - 카톡 글: 잘못 보내도 받은 사람이 바로 알게 첫 줄을 「🔑 나만 보기」로 시작해요
 */
export const KAKAO_TO_ME = "카톡 「나와의 채팅」에 보내기";
export const MANAGE_LINK_WARNING = "친구에게 보내면 친구가 내 편지를 열 수 있어요";
export const manageKakaoText = (name: string | null, when: string) =>
  `🔑 [나만 보기] ${name ? `${name}님의` : "내"} 마일섬 열쇠예요\n${when}\n\n친구에게는 보내지 마세요. 친구에게는 「공유 링크」를 보내요.`;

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
