"use client";

import type { ReactNode } from "react";
import { Button, ScreenLayout } from "@/shared/ui";
import { type HeaderSound, MapHeader } from "./MapHeader";
import styles from "./MyMapScreen.module.css";

/**
 * C03 내 마일섬 (#124). 눈섬 + 헤더(이름 · 편지 수 · 마일스톤 · 플레이어 · 카운트다운) + 아래 가운데 큰 「편지 받기」.
 * 화면만 그려요. 데이터 · 이동 · 시트는 app/map 에서 조합해요.
 * - focus: 요정에게 다가가 있으면 헤더 · 「편지 받기」 대신 이 화면(ElfFocus)을 보여요
 * - immersive: 마일스톤 장식이 열려 있으면 헤더 · 버튼을 숨겨 화면을 비워요
 * - loading: 로딩 화면이 덮고 있는 동안 헤더 · 「편지 받기」를 멈춰 뒀다가, 걷히면 이어서 나와요. mapReady 면 섬이 떠올라요
 * data-tour: 첫 안내(onboarding MiloTour)가 비출 자리예요
 * 3D 섬이 화면을 꽉 채우고 페이지는 스크롤되지 않아요(끌기는 섬 돌리기)
 */
export function MyMapScreen({ name, letterCount, milestone, countdown, map, immersive = false, focus, sound, receiving = true, loading = false, mapReady = true, onShare, onLetters, onMenu, onMilestone, children }: {
  name: string;
  letterCount: number;
  milestone: number;
  countdown: string | null; // null = 아직 계산 전 · 오픈 뒤
  map: ReactNode;
  immersive?: boolean;
  focus?: ReactNode;
  sound?: HeaderSound; // BGM 켜기/끄기 (헤더 마일스톤 왼쪽)
  receiving?: boolean; // 편지를 받는 동안(12/25 0시 전)만 「편지 받기」를 보여요
  loading?: boolean;
  mapReady?: boolean;
  onShare: () => void;
  onLetters?: () => void; // 오픈 뒤 「편지 모아 보고 저장하기」. 볼 편지가 없으면 넘기지 않아요
  onMenu: () => void; // 플레이어 아이콘 → A6-m
  onMilestone: () => void; // 마일스톤 → 장식
  children?: ReactNode; // 시트 · 토스트
}) {
  const plain = !immersive && !focus;
  return (
    <ScreenLayout
      theme="map"
      fit
      background={<><div className={styles.map} data-wait={!mapReady || undefined}>{map}</div>{!immersive && focus}</>}
      top={plain ? <div className={styles.top} data-wait={loading || undefined}><MapHeader name={name} letterCount={letterCount} milestone={milestone} countdown={countdown} sound={sound} onMenu={onMenu} onMilestone={onMilestone} /></div> : undefined}
      cta={plain && receiving ? (
        <Button onClick={onShare} className={styles.receive} data-wait={loading || undefined} data-tour="receive">
          편지 받기
        </Button>
      ) : plain && onLetters ? (
        <Button onClick={onLetters} className={styles.receive} data-wait={loading || undefined}>편지 모아 보고 저장하기</Button>
      ) : undefined}
    >
      {children}
    </ScreenLayout>
  );
}
