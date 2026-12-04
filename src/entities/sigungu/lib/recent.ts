import { useMemo, useSyncExternalStore } from "react";
import { findSigungu } from "./regions";

/**
 * 최근 고른 지역. 기기 저장소에 시군구 코드만, 최대 5개 (서버 API 없음, ARCHITECTURE §7-④).
 * 인앱 브라우저는 앱을 끄면 지워지기도 하고, 저장소가 막힌 브라우저도 있어서 실패해도 조용히 넘어가요.
 */
const KEY = "milero.recentSigungu";
const MAX = 5;

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((c): c is string => typeof c === "string" && !!findSigungu(c)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

/** 서버에서 그릴 때는 빈 목록, 브라우저에서는 저장된 목록 */
export function useRecentSigungu(): string[] {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return useMemo(() => parse(raw), [raw]);
}

export function saveRecent(code: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([code, ...parse(readRaw()).filter((c) => c !== code)].slice(0, MAX)));
  } catch {
    // 저장소가 막혀 있으면 최근 목록 없이 써요
  }
}
