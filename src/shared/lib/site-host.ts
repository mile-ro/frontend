import { useSyncExternalStore } from "react";
import { publicEnv } from "@/shared/config/public-env";

/**
 * 화면 문구에 보여 줄 사이트 주소(프로토콜 없이, 예: milero.kr · dev.hanmadi.link).
 * 실제 공유 · 관리 링크는 백엔드가 주고, 이건 입력 예시나 안내 그림처럼 화면에 적힌 글자에만 써요.
 * 1. NEXT_PUBLIC_SITE_URL 이 있으면 그 주소 2. 없으면 지금 접속한 주소 3. 그것도 모르면(서버에서 그릴 때) milero.kr
 */
export const DEFAULT_SITE_HOST = "milero.kr";

/** 주소 문자열에서 호스트만 꺼내요. 모양이 틀리면 빈 문자열 */
export function hostOf(url: string): string {
  try {
    return url ? new URL(url).host : "";
  } catch {
    return "";
  }
}

const envHost = () => hostOf(publicEnv.siteUrl);
const clientHost = () => envHost() || window.location.host || DEFAULT_SITE_HOST;
const serverHost = () => envHost() || DEFAULT_SITE_HOST;
const subscribe = () => () => {}; // 주소는 페이지가 떠 있는 동안 바뀌지 않아요

/** 서버에서 그린 글자와 처음 붙을 때 어긋나지 않게(hydration) 서버 값으로 그린 뒤 접속 주소로 바꿔요 */
export function useSiteHost(): string {
  return useSyncExternalStore(subscribe, clientHost, serverHost);
}
