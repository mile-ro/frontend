/**
 * GA로 보내는 경로에서 토큰·id를 가려요. `/m/<관리 토큰>`은 절대 그대로 나가면 안 돼요.
 * `/m/…`은 어떤 형태여도 `/m/[token]`, `/c/<id>/…`는 `/c/[mapId]/…`로 바꿔요. 쿼리·해시는 버려요.
 */
export function maskPath(path: string): string {
  const pathname = path.split(/[?#]/)[0];
  if (pathname === "/m" || pathname.startsWith("/m/")) return "/m/[token]";
  return pathname.replace(/^\/c\/[^/]+/, "/c/[mapId]");
}

/** 전체 URL(referrer 등)용. 못 읽으면 빈 문자열 */
export function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.origin + maskPath(u.pathname);
  } catch {
    return "";
  }
}
