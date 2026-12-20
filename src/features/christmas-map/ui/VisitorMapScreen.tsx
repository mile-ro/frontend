"use client";

import type { ReactNode } from "react";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, ScreenLayout, SheetActions } from "@/shared/ui";
import { type HeaderSound, MapHeader } from "./MapHeader";
import { useFoldPanel } from "./use-fold-panel";
import styles from "./VisitorMapScreen.module.css";

/**
 * C01 친구 마일섬 (#124). 눈섬 + 아래 이름표 테마 판(딤 없음, 늘 떠 있음).
 * 화면만 그려요. 데이터 · 이동은 app/c/[mapId] 에서 조합해요.
 * - focus: 요정에게 다가가 있으면 헤더 · 아래 판 대신 이 화면(ElfFocus)
 * - closed: 12/25 0시가 지나 새 편지를 못 남길 때(MAILBOX_CLOSED). 「편지 쓰기」를 숨겨요
 * - 섬을 만지거나(누르기 · 끌기 · 휠) 판을 끌어내리면 접혀 「편지 쓰기」 버튼만 남아요(섬을 넓게 보려고). 손잡이를 누르거나 끌어올리면 펼쳐져요.
 *   편지를 못 남기는 closed 때는 남길 버튼이 없어서 접지 않아요
 * - loading: 로딩 화면이 덮고 있는 동안 헤더 · 판을 멈춰 뒀다가, 걷히면 헤더 → 판 순서로 나와요. mapReady 면 섬이 떠올라요
 * - leaving: 「편지 쓰기」로 넘어가는 중. 섬 · 헤더 · 판이 사라지고 다음 화면과 같은 눈 내리는 밤하늘만 남아요
 */
export function VisitorMapScreen({ name, letterCount, milestone, countdown, closed, map, focus, sound, writing, onWrite, onMakeMine, onMine, toast, dialog, loading = false, mapReady = true, leaving = false }: {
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
  dialog?: ReactNode; // 화면 안에 그려야 해요(body 바로 아래에 두면 body > * 의 min-height 로 늘어나요)
  loading?: boolean;
  mapReady?: boolean;
  leaving?: boolean;
}) {
  const foldable = !closed;
  const { open, setOpen, panelProps } = useFoldPanel(foldable);
  const isFolded = !open;
  const fold = () => setOpen(false);
  return (
    <ScreenLayout
      theme="map"
      fit
      background={<><div className={styles.map} data-closed={closed || undefined} data-wait={!mapReady || undefined} data-leaving={leaving || undefined} onPointerDownCapture={fold} onWheelCapture={fold}>{map}</div>{focus}{leaving && <div className={styles.snow}><Snowfall /></div>}</>}
      top={focus ? undefined : <div className={styles.top} data-wait={loading || undefined} data-leaving={leaving || undefined}><MapHeader name={name} letterCount={letterCount} milestone={milestone} countdown={countdown} sound={sound} /></div>}
    >
      {!focus && (
        <section className={styles.panel} aria-label={`${name}에게 편지 남기기`} data-folded={isFolded || undefined} data-wait={loading || undefined} data-leaving={leaving || undefined} {...panelProps}>
          {foldable && (
            <button type="button" className={styles.grip} onClick={() => setOpen((o) => !o)} aria-expanded={!isFolded} aria-label={isFolded ? "안내 펼치기" : "안내 접기"} />
          )}
          <div className={styles.fold} data-fold aria-hidden={isFolded || undefined} inert={isFolded || undefined}>
            <div className={styles.head} onClick={foldable ? fold : undefined}>
              <h2 className={styles.title}>{closed ? "편지를 받는 시간이 끝났어요" : `${name}님에게\n크리스마스 편지를 남겨요`}</h2>
              <p className={styles.desc}>{closed ? "12월 25일 0시에 편지들이 열렸어요" : letterCount ? "요정을 누르면 누가 보냈는지 볼 수 있어요" : "편지를 보내면 내 요정이 이 섬에 찾아와요"}</p>
            </div>
          </div>
          {!closed && <Button onClick={onWrite} aria-busy={writing || undefined}>편지 쓰기</Button>}
          <div className={styles.fold} data-fold aria-hidden={isFolded || undefined} inert={isFolded || undefined}>
            <SheetActions>
              <Button variant="text" onClick={onMakeMine}>나도 받아 보기</Button>
              <Button variant="text" onClick={onMine}>이미 있어요</Button>
            </SheetActions>
          </div>
        </section>
      )}
      <div className={styles.toast} data-low={focus ? true : undefined} data-folded={isFolded || undefined}>{toast}</div>
      {dialog}
    </ScreenLayout>
  );
}
