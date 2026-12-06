"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Icon, ScreenLayout } from "@/shared/ui";
import { useOpenLetter, usePrefetchLetter } from "../api/use-open-letter";
import { LetterPaper, PaperState } from "./LetterPaper";
import styles from "./LetterViewer.module.css";

const SWIPE_PX = 40; // 이만큼 가로로 밀면 넘겨요

/**
 * C06 편지 보기 (Figma v3.3 3293:51285). 받은 편지를 한 통씩 넘겨 봐요.
 * - 오른쪽을 누르거나 왼쪽으로 밀면 다음, 왼쪽을 누르거나 오른쪽으로 밀면 이전. 키보드 ← → 도 돼요
 * - 보이는 편지만 POST …/open 으로 열고, 다음 편지는 미리 열어 둬요
 * - 마지막 편지에서 다음 → onDone (C07). 「X」 → onClose (C05)
 * - 편지가 솟아오르는 움직임(480ms)만 넣었어요. 선물 상자 그림은 아직 없어요
 */
export function LetterViewer({ letterIds, onClose, onDone }: {
  letterIds: number[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const letterId = letterIds[index] ?? null;
  const letter = useOpenLetter(letterId);
  const prefetch = usePrefetchLetter();
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const next = () => (index + 1 < letterIds.length ? setIndex(index + 1) : onDone());
  const prev = () => setIndex(Math.max(0, index - 1));

  useEffect(() => {
    const id = letterIds[index + 1];
    if (id !== undefined) void prefetch(id).catch(() => {}); // 미리 열기는 실패해도 그 편지에서 다시 열어요
  }, [index, letterIds, prefetch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
    swiped.current = false;
  };
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(e.clientY - s.y)) return; // 세로로 민 건 스크롤
    swiped.current = true; // 밀고 뗀 손가락이 탭(click)으로 한 번 더 넘기지 않게
    if (dx < 0) next();
    else prev();
  };
  const tap = (go: () => void) => () => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    go();
  };

  return (
    <ScreenLayout
      top={
        <div className={styles.top}>
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
          <p className={styles.count} aria-live="polite">
            <span>{index + 1}</span> <span className={styles.total}>/ {letterIds.length}</span>
          </p>
          <span className={styles.spacer} />
        </div>
      }
      cta={<p className={styles.hint}>스와이프로 넘겨보세요</p>}
    >
      <div className={styles.stage} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => (start.current = null)}>
        <button type="button" className={styles.prevZone} onClick={tap(prev)} aria-label="이전 편지" disabled={index === 0} />
        <button type="button" className={styles.nextZone} onClick={tap(next)} aria-label={index + 1 < letterIds.length ? "다음 편지" : "다 읽었어요"} />
        <div key={letterId ?? "none"} className={styles.rise} data-error={letter.isError || undefined}>
          {letter.data ? <LetterPaper letter={letter.data} /> : <PaperState error={letter.isError} onRetry={() => letter.refetch()} />}
        </div>
      </div>
    </ScreenLayout>
  );
}

