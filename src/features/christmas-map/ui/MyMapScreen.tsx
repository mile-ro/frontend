"use client";

import type { ReactNode } from "react";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Fab, ScreenLayout } from "@/shared/ui";
import { MapHeader } from "./MapHeader";

/**
 * C03 내 마일맵 · 오픈 전 (Figma v3.3 3293:49891). 밤 지도 + 헤더(이름 · 편지 수 · 카운트다운) + FAB 「편지 받기」.
 * 화면만 그려요. 데이터 · 이동 · 시트는 app/map 에서 조합해요.
 * 편지 0통이어도 평소 지도 그대로예요.
 */
export function MyMapScreen({ name, letterCount, countdown, map, onShare, onMenu, children }: {
  name: string;
  letterCount: number;
  countdown: string | null; // null = 아직 계산 전 · 오픈 뒤
  map: ReactNode;
  onShare: () => void;
  onMenu: () => void; // MY 버튼 → C03-m
  children?: ReactNode; // 시트 · 토스트
}) {
  return (
    <ScreenLayout
      theme="map"
      background={<>{map}<Snowfall /></>}
      top={<MapHeader name={name} letterCount={letterCount} countdown={countdown} onMenu={onMenu} />}
    >
      <Fab onClick={onShare}>편지 받기</Fab>
      {children}
    </ScreenLayout>
  );
}
