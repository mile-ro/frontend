import { isInAppBrowser } from "@/shared/lib/in-app-browser";
import { publicEnv } from "@/shared/config/public-env";
import type { AnalyticsEvents, CommonParams } from "./events";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** GA_ID가 없으면 true. 스크립트도 이벤트도 모두 꺼요 */
export const analyticsOff = !publicEnv.gaId;

/** 처음 들어온 화면 종류 (페이지를 새로 열 때마다 정해져요) */
function entryFrom(): CommonParams["entry_from"] {
  const p = typeof location === "undefined" ? "" : location.pathname;
  if (p === "/") return "landing";
  if (p.startsWith("/c/")) return "visitor";
  if (p.startsWith("/m/")) return "manage";
  return "other";
}
let entry: CommonParams["entry_from"] | undefined;

export function commonParams(): CommonParams {
  entry ??= entryFrom();
  return { season: "christmas", entry_from: entry, in_app: isInAppBrowser() };
}

/** 어떤 상황에서도 던지지 않아요 (GA가 꺼져 있거나, 광고 차단으로 막혀도 화면은 그대로) */
export function track<E extends keyof AnalyticsEvents>(name: E, params?: AnalyticsEvents[E]) {
  if (analyticsOff) return;
  try {
    window.gtag?.("event", name, { ...commonParams(), ...params });
  } catch {
    // 분석 실패가 서비스 동작을 막지 않아요
  }
}
