/**
 * 인앱 브라우저(인스타·카톡 등) 판별. UA 문자열만 봐요.
 * 파일 다운로드·카카오 공유·클립보드가 막힐 수 있어서 분기와 GA `in_app` 값에 써요.
 */
export type InAppBrowser = "instagram" | "kakaotalk" | "facebook" | "line" | "naver" | "band";

const PATTERNS: [InAppBrowser, RegExp][] = [
  ["instagram", /Instagram/i],
  ["kakaotalk", /KAKAOTALK/i],
  ["facebook", /FBAN|FBAV|FB_IAB/],
  ["line", /\bLine\//i],
  ["naver", /NAVER\(inapp/i],
  ["band", /\bBAND\//i],
];

export function detectInAppBrowser(ua: string): InAppBrowser | null {
  return PATTERNS.find(([, re]) => re.test(ua))?.[0] ?? null;
}

/** 브라우저에서만 불러요. 서버에서는 false */
export function isInAppBrowser(): boolean {
  return typeof navigator !== "undefined" && detectInAppBrowser(navigator.userAgent) !== null;
}
