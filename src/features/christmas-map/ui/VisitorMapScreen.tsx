"use client";

import type { ReactNode } from "react";
import { Button, ScreenLayout, SheetActions } from "@/shared/ui";
import { type HeaderSound, MapHeader } from "./MapHeader";
import styles from "./VisitorMapScreen.module.css";

/**
 * C01 친구 마일섬 (#124). 눈섬 + 아래 이름표 테마 판(딤 없음, 늘 떠 있음).
 * 화면만 그려요. 데이터 · 이동은 app/c/[mapId] 에서 조합해요.
 * - focus: 요정에게 다가가 있으면 헤더 · 아래 판 대신 이 화면(ElfFocus)
 * - closed: 12/25 0시가 지나 새 편지를 못 남길 때(MAILBOX_CLOSED). 「편지 쓰기」를 숨겨요
 * 예전에는 손잡이 달린 바텀시트였는데 끌어도 안 닫혀서 어색했어요. 그래서 손잡이 없는 판으로 바꿨어요
 */
export function VisitorMapScreen({ name, letterCount, milestone, countdown, closed, map, focus, sound, writing, onWrite, onMakeMine, onMine, toast }: {
  name: string;
  letterCount: number;
  milestone: number;
  countdown: string | null; // null = 아직 계산 전 · 오픈 뒤
  closed: boolean;
  map?: ReactNode;
  focus?: ReactNode;
  sound?: HeaderSound; // BGM 켜기/끄기 (헤더 마일스톤 왼쪽)
  writing: boolean;
  onWrite: () => void;
  onMakeMine: () => void;
  onMine: () => void;
  toast: ReactNode;
}) {
  return (
    <ScreenLayout
      theme="map"
      fit
      background={<>{map}{focus}</>}
      top={focus ? undefined : <MapHeader name={name} letterCount={letterCount} milestone={milestone} countdown={countdown} sound={sound} />}
    >
      {!focus && (
        <section className={styles.panel} aria-label={`${name}에게 편지 남기기`}>
          <div className={styles.head}>
            <h2 className={styles.title}>{closed ? "편지를 받는 시간이 끝났어요" : `${name}님에게\n크리스마스 편지를 남겨요`}</h2>
            <p className={styles.desc}>{closed ? "12월 25일 0시에 편지들이 열렸어요" : letterCount ? "요정을 누르면 누가 보냈는지 볼 수 있어요" : "편지를 보내면 내 요정이 이 섬에 찾아와요"}</p>
          </div>
          {!closed && <Button onClick={onWrite} aria-busy={writing || undefined}>편지 쓰기</Button>}
          <SheetActions>
            <Button variant="text" onClick={onMakeMine}>나도 받아 보기</Button>
            <Button variant="text" onClick={onMine}>이미 있어요</Button>
          </SheetActions>
        </section>
      )}
      <div className={styles.toast} data-low={focus ? true : undefined}>{toast}</div>
    </ScreenLayout>
  );
}
