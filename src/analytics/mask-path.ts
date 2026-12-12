/** 유입 경로를 보려고 GA에 남기는 쿼리. 이 밖의 쿼리·해시는 버려요 (토큰이 섞여 있을 수 있어서) */
const KEPT_PARAMS = /^(from|utm_(source|medium|campaign|content|term))$/;

/**
 * GA로 보내는 경로에서 토큰·id를 가려요. `/m/<관리 토큰>`은 절대 그대로 나가면 안 돼요.
 * `/m/…`은 어떤 형태여도 `/m/[token]`, `/c/<id>/…`는 `/c/[mapId]/…`로 바꿔요.
 * 쿼리는 유입 경로(`from`, `utm_*`)만 남겨요. 예: `/?from=story&x=1#a` → `/?from=story`
 */
export function maskPath(path: string): string {
  const [pathname, query = ""] = path.split("#")[0].split("?");
  const masked = pathname === "/m" || pathname.startsWith("/m/") ? "/m/[token]" : pathname.replace(/^\/c\/[^/]+/, "/c/[mapId]");
  return masked + keptQuery(query);
}

function keptQuery(query: string): string {
  const kept = new URLSearchParams();
  new URLSearchParams(query).forEach((value, key) => {
    if (KEPT_PARAMS.test(key)) kept.append(key, value);
  });
  const s = kept.toString();
  return s ? `?${s}` : "";
}

/** 전체 URL(referrer 등)용. 못 읽으면 빈 문자열 */
export function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.origin + maskPath(u.pathname + u.search);
  } catch {
    return "";
  }
}
