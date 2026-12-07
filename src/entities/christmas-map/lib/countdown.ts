"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { queryKeys } from "@/shared/query/keys";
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

const RETRY_MS = 1500;
const MAX_RETRY = 40;
const JITTER_MS = 2000;

/**
 * 카운트다운이 0 이 되면 마일맵을 다시 받아요. 서버가 상태를 요청 시점에 계산해서 재조회만 하면 바로 넘어가요.
 * 모두가 0시 정각에 몰리지 않게 첫 요청은 0~2초 흩뜨리고, 아직 COLLECTING 이거나 실패하면 1.5초 간격으로 약 1분까지 다시 받아요.
 */
export function useRefetchAtOpen(milemapId: string | null, status: string | undefined, untilOpen: number | null) {
  const qc = useQueryClient();
  const waiting = untilOpen === 0 && status === "COLLECTING" && Boolean(milemapId);
  useEffect(() => {
    if (!waiting || !milemapId) return;
    const refetch = () => void qc.invalidateQueries({ queryKey: queryKeys.milemap(milemapId) });
    let retries = 0;
    let id: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      refetch();
      id = setInterval(() => (retries++ < MAX_RETRY ? refetch() : clearInterval(id)), RETRY_MS);
    }, Math.random() * JITTER_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [waiting, milemapId, qc]);
}
