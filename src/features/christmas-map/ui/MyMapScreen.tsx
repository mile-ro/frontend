"use client";

import type { ReactNode } from "react";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Fab, ScreenLayout } from "@/shared/ui";
import { MapHeader } from "./MapHeader";

/**
 * C03 내 마일섬 · 오픈 전 (Figma v3.3 3293:49891). 밤 지도 + 헤더(이름 · 편지 수 · 카운트다운) + FAB 「편지 받기」.
 * 화면만 그려요. 데이터 · 이동 · 시트는 app/map 에서 조합해요.
 * 편지 0통이어도 평소 지도 그대로예요.
 */
export function MyMapScreen({ name, letterCount, countdown, map, immersive = false, onShare, onMenu, children }: {
  name: string;
  letterCount: number;
  countdown: string | null; // null = 아직 계산 전 · 오픈 뒤
  map: ReactNode;
  immersive?: boolean; // 3D 지도 도구(랜드마크 보관함 · 카드)가 열려 있으면 헤더 · 「편지 받기」를 숨겨 화면을 비워요
  onShare: () => void;
  onMenu: () => void; // 유저 아이콘 → A6-m
  children?: ReactNode; // 시트 · 토스트
}) {
  return (
    <ScreenLayout
      theme="map"
      background={<>{map}<Snowfall /></>}
      top={immersive ? undefined : <MapHeader name={name} letterCount={letterCount} countdown={countdown} onMenu={onMenu} />}
    >
      {!immersive && <Fab onClick={onShare}>편지 받기</Fab>}
      {children}
    </ScreenLayout>
  );
}
