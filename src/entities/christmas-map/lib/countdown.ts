"use client";

import { useEffect, useState } from "react";
import { serverNow } from "@/shared/lib/server-clock";

/**
 * 오픈 시각. 서버 시즌 상수와 같은 값이에요(backend docs/milemap-api.md 「시즌 상수」).
 * 마일맵 보기 응답에 없어서 앱 고정값으로 둬요. 열 수 있는지는 서버가 판단하고, 여기는 화면 표시용이에요.
 */
export const OPENS_AT = Date.parse("2026-12-25T00:00:00+09:00");

/** 남은 ms → "2일 14:03:22" · 하루 안 남으면 "14:03:22" */
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86_400);
  const hms = [Math.floor((total % 86_400) / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return days > 0 ? `${days}일 ${hms}` : hms;
}

/** 오픈까지 남은 시간(ms). serverNow() 기준으로 1초마다 바뀌어요. 서버에서 그릴 때는 null */
export function useUntilOpen(target = OPENS_AT): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, target - serverNow()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target]);
  return left;
}
