"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { Icon, ScreenLayout } from "@/shared/ui";
import { openFailure, useOpenLetter } from "../api/use-open-letter";
import { LetterPaper, PaperState } from "./LetterPaper";
import styles from "./LetterViewer.module.css";

const SWIPE_PX = 40; // 이만큼 가로로 밀면 넘겨요
const TAP_GAP_MS = 250; // 두 번 톡톡 눌러 한 통을 안 보고 지나가지 않게

/**
 * C06 편지 보기 (Figma v3.3 3293:51285). 받은 편지를 한 통씩 넘겨 봐요.
 * - 오른쪽을 누르거나 왼쪽으로 밀면 다음, 왼쪽을 누르거나 오른쪽으로 밀면 이전. 키보드 ← → 도 돼요
 * - 보이는 편지만 POST …/open 으로 열어요. 미리 열면 안 본 편지도 서버에서 읽음이 돼서 미리 열지 않아요
 * - 너무 빨리 넘기지 않게 넘긴 뒤 TAP_GAP_MS 동안은 탭을 받지 않아요 (스와이프 · 키보드는 그대로)
 * - 세션이 사라지면(401) onSessionLost. 403 · 404 · 409 는 「열 수 없는 편지예요」
 * - 마지막 편지에서 다음 → onDone (C07). 「X」 → onClose (C05)
 * - 편지가 솟아오르는 움직임(480ms)만 넣었어요. 선물 상자 그림은 아직 없어요
 */
export function LetterViewer({ letterIds, onClose, onDone, onSessionLost }: {
  letterIds: number[];
  onClose: () => void;
  onDone: () => void;
  onSessionLost: () => void; // 쿠키가 사라졌어요 → 관리 링크로 되찾기(C09)
}) {
  const [index, setIndex] = useState(0);
  const letterId = letterIds[index] ?? null;
  const letter = useOpenLetter(letterId);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const lastTap = useRef(0);
  const failure = letter.isError ? openFailure(letter.error) : null;

  const counted = useRef(new Set<number>()); // 편지마다 한 번 (사진 주소 새로고침 재조회로 다시 세지 않게)
  useEffect(() => {
    if (!letter.isSuccess || letterId === null || counted.current.has(letterId)) return;
    counted.current.add(letterId);
    track("letter_open");
  }, [letter.isSuccess, letterId]);

  const next = () => (index + 1 < letterIds.length ? setIndex(index + 1) : onDone());
  const prev = () => setIndex(Math.max(0, index - 1));

  useEffect(() => {
    if (failure === "session") onSessionLost();
  }, [failure, onSessionLost]);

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
    const now = performance.now();
    if (now - lastTap.current < TAP_GAP_MS) return;
    lastTap.current = now;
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
          {letter.data ? <LetterPaper letter={letter.data} onPhotoExpired={() => void letter.refetch()} /> : <PaperState error={letter.isError} closed={failure === "closed"} onRetry={() => letter.refetch()} />}
        </div>
      </div>
    </ScreenLayout>
  );
}

