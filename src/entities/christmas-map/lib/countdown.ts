"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { queryKeys } from "@/shared/query/keys";
import { serverNow } from "@/shared/lib/server-clock";

/**
 * 오픈 시각. 서버 시즌 상수와 같은 값이에요(backend docs/milemap-api.md 「시즌 상수」).
 * 마일섬 보기 응답에 없어서 앱 고정값으로 둬요. 열 수 있는지는 서버가 판단하고, 여기는 화면 표시용이에요.
 */
export const OPENS_AT = Date.parse("2026-12-25T00:00:00+09:00");

/** 남은 ms → "DD:HH:MM:SS" (예: 2일 14시간 3분 22초 → "02:14:03:22") */
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(total / 86_400), Math.floor((total % 86_400) / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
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

const RETRY_MS = 3000;
const MAX_RETRY = 20;
const JITTER_MS = 3000;
const SLOW_RETRY_MS = 30_000; // MAX_RETRY 번 다 쓴 뒤에도 서버가 회복되면 넘어가게, 낮은 빈도로 계속 받아요

/**
 * 카운트다운이 0 이 되면 마일섬을 다시 받아요. 서버가 상태를 요청 시점에 계산해서 재조회만 하면 바로 넘어가요.
 * 모두가 0시 정각에 몰리지 않게 첫 요청은 0~3초 흩뜨리고, 아직 COLLECTING 이거나 실패하면 3초 간격으로 약 1분까지, 그 뒤에는 30초 간격으로 계속 다시 받아요.
 * 진행 중인 요청은 끊지 않아요(cancelRefetch: false). 끊고 새로 보내면 서버가 느릴 때 3초 안에 답을 받는 사람이 아무도 없어요.
 * 간격이 짧으면 접속자 수 ÷ 간격만큼 요청이 계속 쌓여서(2000명이 1.5초 간격이면 초당 약 1300건) 서버가 한꺼번에 무너져요. 근거는 이슈 #162.
 */
export function useRefetchAtOpen(milemapId: string | null, status: string | undefined, untilOpen: number | null) {
  const qc = useQueryClient();
  const waiting = untilOpen === 0 && status === "COLLECTING" && Boolean(milemapId);
  useEffect(() => {
    if (!waiting || !milemapId) return;
    const refetch = () => void qc.invalidateQueries({ queryKey: queryKeys.milemap(milemapId) }, { cancelRefetch: false });
    let retries = 0;
    let id: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      refetch();
      id = setTimeout(tick, retries++ < MAX_RETRY ? RETRY_MS : SLOW_RETRY_MS);
    };
    const first = setTimeout(tick, Math.random() * JITTER_MS);
    return () => {
      clearTimeout(first);
      clearTimeout(id);
    };
  }, [waiting, milemapId, qc]);
}
