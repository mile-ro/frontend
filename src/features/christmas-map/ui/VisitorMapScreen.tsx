"use client";

import type { ReactNode } from "react";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { BottomSheet, Button, Countdown, ScreenLayout, SheetActions, SheetHead } from "@/shared/ui";
import styles from "./VisitorMapScreen.module.css";

/**
 * C01 친구 마일맵 (Figma v3.3 3293:50575). 밤 지도 + 아래 고정 시트(딤 없음).
 * 화면만 그려요. 데이터 · 이동은 app/c/[mapId] 에서 조합해요.
 * - 지도 바닥 · 편지 핀은 #19(C03)에서 entities/christmas-map/ui 로 만들어서 map 슬롯에 넣어요
 * - closed: 12/25 0시가 지나 새 편지를 못 남길 때(MAILBOX_CLOSED). 「편지 쓰기」를 숨겨요
 */
export function VisitorMapScreen({ name, letterCount, countdown, closed, map, writing, onWrite, onMakeMine, onMine, toast }: {
  name: string;
  letterCount: number;
  countdown: string | null; // null = 아직 계산 전 · 오픈 뒤
  closed: boolean;
  map?: ReactNode;
  writing: boolean;
  onWrite: () => void;
  onMakeMine: () => void;
  onMine: () => void;
  toast: ReactNode;
}) {
  return (
    <ScreenLayout
      theme="map"
      background={map ?? <Snowfall />}
      top={
        <header className={styles.header}>
          <h1 className={styles.name}>{name}의 마일맵</h1>
          <p className={styles.count}>편지 {letterCount}통</p>
          {countdown && <Countdown value={countdown} />}
        </header>
      }
    >
      <BottomSheet open dim={false} onClose={() => {}} label={`${name}에게 편지 남기기`} className={styles.sheet}>
        {closed ? (
          <SheetHead title={"편지를 받는 시간이\n끝났어요"} description="12월 25일 0시에 편지들이 열렸어요" />
        ) : (
          <SheetHead title={`${name}에게\n편지 한 통 남겨요`} description="이름 대신 닉네임으로 남겨요" />
        )}
        <div className={styles.actions}>
          {!closed && (
            <Button onClick={onWrite} aria-busy={writing || undefined}>편지 쓰기</Button>
          )}
          <SheetActions>
            <Button variant="text" onClick={onMakeMine}>나도 받아 보기</Button>
            <Button variant="text" onClick={onMine}>이미 있어요</Button>
          </SheetActions>
        </div>
      </BottomSheet>
      {/* 시트는 transform 이 있어서 안에 두면 fixed 위치가 시트 기준이 돼요. 밖에 두고 시트 위로 올려요 */}
      <div className={styles.toast}>{toast}</div>
    </ScreenLayout>
  );
}
