"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { track } from "@/analytics/track";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Icon, ScreenLayout, useToast } from "@/shared/ui";
import { openFailure, openLetterQuery, useOpenLetter } from "../api/use-open-letter";
import { LetterPaper, type LetterPreview, PaperState, usePreloadNeighbors } from "./LetterPaper";
import styles from "./LetterViewer.module.css";

const SWIPE_PX = 40; // 이만큼 가로로 밀면 넘겨요
const TAP_GAP_MS = 250; // 두 번 톡톡 눌러 한 통을 안 보고 지나가지 않게

/**
 * C2 편지 보기 (Figma C: 12/25 0시 오픈). 밤하늘 위에서 받은 편지를 한 통씩 넘겨 봐요.
 * 편지는 쓴 사람이 고른 오브제의 편지지-v2 로 보여요 (LetterPaper)
 * - 오른쪽을 누르거나 왼쪽으로 밀면 다음, 왼쪽을 누르거나 오른쪽으로 밀면 이전. 키보드 ← → 도 돼요
 * - 보이는 편지만 POST …/open 으로 열어요. 미리 열면 안 본 편지도 서버에서 읽음이 돼서 미리 열지 않아요
 * - 너무 빨리 넘기지 않게 넘긴 뒤 TAP_GAP_MS 동안은 탭을 받지 않아요 (스와이프 · 키보드는 그대로)
 * - 세션이 사라지면(401) onSessionLost. 403 · 404 · 409 는 「열 수 없는 편지예요」
 * - 다음 편지는 먼저 열어 보고, 열리면 넘어가요. 서버 오류 · 네트워크로 못 열면 지금 편지에 남고 안내해요(다시 넘기면 다시 열어요).
 *   다시 눌러도 안 열리는 편지(403 · 404 · 409)는 넘어가서 「열 수 없는 편지예요」를 보여요
 * - 마지막 편지에서 다음 → onDone (C07). 받는 동안은 더 안 눌리고, 실패하면 토스트. 「X」 → onClose (C05)
 * - 키를 누르고 있어도(e.repeat) 한 통만 넘어가요. Esc 는 닫기(C05). 위 진행 막대, 마지막 편지엔 안내 문구, 밀 때는 편지가 손가락을 따라가요
 * - 편지가 솟아오르는 움직임(480ms)만 넣었어요. 선물 상자 그림은 아직 없어요
 * - 여는 동안에도 핀 정보로 그 편지의 편지지 · 그림 · 지역 · From. 을 먼저 그리고, 다음 편지 그림은 미리 받아 둬요.
 *   본문은 미리 열지 않아요(여는 순간 서버가 읽음으로 쳐요)
 */
export function LetterViewer({ letters, onClose, onDone, onSessionLost, onPreviewExpired }: {
  letters: (LetterPreview & { letterId: number })[]; // 지도 핀 (주인이라 letterId 가 있어요)
  onClose: () => void;
  onDone: () => Promise<void>; // 마일섬을 다시 받아 와요. 실패하면 던져요
  onSessionLost: () => void; // 쿠키가 사라졌어요 → 관리 링크로 되찾기(C09)
  onPreviewExpired: () => void; // 핀의 스티커 주소가 만료됐어요 → 마일섬을 다시 받아요
}) {
  const [index, setIndex] = useState(0);
  const letterIds = letters.map((l) => l.letterId);
  const letterId = letterIds[index] ?? null;
  const letter = useOpenLetter(letterId);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const lastTap = useRef(0);
  const failure = letter.isError ? openFailure(letter.error) : null;
  const [finishing, setFinishing] = useState(false); // 마지막 편지 다음을 받는 중
  const { toast, show } = useToast();

  const finishRef = useRef(false); // 동시에 두 번 불려도 한 번만 (setFinishing 은 다음 렌더에야 바뀌어요)
  const finish = async () => {
    if (finishRef.current) return;
    finishRef.current = true;
    setFinishing(true);
    try {
      await onDone();
    } catch {
      show("확인하지 못했어요. 다시 눌러 주세요");
    } finally {
      finishRef.current = false;
      setFinishing(false);
    }
  };
  const qc = useQueryClient();
  const [moving, setMoving] = useState(false); // 다음 편지를 여는 중
  const movingRef = useRef(false); // 빠르게 두 번 넘겨도 한 번만 (setMoving 은 다음 렌더에야 바뀌어요)
  const next = async () => {
    if (finishing || movingRef.current) return;
    if (index + 1 >= letterIds.length) return void finish();
    const target = index + 1;
    movingRef.current = true;
    setMoving(true);
    try {
      await qc.fetchQuery(openLetterQuery(letterIds[target]));
      setIndex(target);
    } catch (e) {
      if (openFailure(e) === "retry") show("다음 편지를 열지 못했어요. 다시 넘겨 주세요", { error: true });
      else setIndex(target); // 세션 끊김은 onSessionLost, 열 수 없는 편지는 그 편지지에서 안내해요
    } finally {
      movingRef.current = false;
      setMoving(false);
    }
  };
  const prev = () => {
    if (!finishing && !moving) setIndex(Math.max(0, index - 1));
  };

  const counted = useRef(new Set<number>()); // 편지마다 한 번 (사진 주소 새로고침 재조회로 다시 세지 않게)
  useEffect(() => {
    if (!letter.isSuccess || letterId === null || counted.current.has(letterId)) return;
    counted.current.add(letterId);
    track("letter_open");
  }, [letter.isSuccess, letterId]);

  usePreloadNeighbors(letters, index); // 앞 · 뒤 편지 그림을 미리 받아 둬서 넘기자마자 편지지가 바로 보여요

  useEffect(() => {
    if (failure === "session") onSessionLost();
  }, [failure, onSessionLost]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose(); // 누르고 있어도 닫기는 한 번이면 돼요
      if (e.repeat) return;
      if (e.key === "ArrowRight") void next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const drag = useRef<HTMLDivElement>(null);
  // 밀고 있는 동안 편지가 손가락을 따라가요. 동작 줄이기 설정이면 따라가지 않아요
  const follow = (dx: number) => {
    const el = drag.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.style.transition = dx ? "none" : "transform 200ms ease-out";
    el.style.transform = dx ? `translateX(${dx}px)` : "";
  };
  const onPointerDown = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
    swiped.current = false;
  };
  const onPointerMove = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > Math.abs(e.clientY - s.y)) follow(dx / 2);
  };
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    follow(0);
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(e.clientY - s.y)) return; // 세로로 민 건 스크롤
    swiped.current = true; // 밀고 뗀 손가락이 탭(click)으로 한 번 더 넘기지 않게
    if (dx < 0) void next();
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
    // 밀기는 편지 위뿐 아니라 화면 어디서든 받아요(편지가 작아도 쉽게 넘기도록). 넘기기 탭 자리는 편지 쪽에만 둬요
    <div className={styles.area} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { start.current = null; follow(0); }}>
    <ScreenLayout
      theme="sky"
      background={<Snowfall />}
      top={
        <div className={styles.top}>
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
          <p className={styles.count} aria-live="polite">
            <span>{index + 1}</span> <span className={styles.total}>/ {letterIds.length}</span>
          </p>
          <span className={styles.spacer} />
          <div className={styles.bar} role="progressbar" aria-label="읽은 편지" aria-valuemin={1} aria-valuemax={letterIds.length} aria-valuenow={index + 1}>
            <span style={{ width: `${((index + 1) / letterIds.length) * 100}%` }} />
          </div>
        </div>
      }
      cta={<p className={styles.hint}>{index + 1 === letterIds.length ? "마지막 편지예요. 한 번 더 넘기면 다 읽어요" : "스와이프로 넘겨보세요"}</p>}
    >
      <div className={styles.stage}>
        <button type="button" className={styles.prevZone} onClick={tap(prev)} aria-label="이전 편지" disabled={index === 0} />
        <button type="button" className={styles.nextZone} onClick={() => tap(() => void next())()} disabled={finishing || moving} aria-label={index + 1 < letterIds.length ? "다음 편지" : "다 읽었어요"} />
        <div ref={drag}>
          <div key={letterId ?? "none"} className={styles.rise} data-error={letter.isError || undefined}>
            {letter.data ? <LetterPaper letter={letter.data} onPhotoExpired={() => void letter.refetch()} /> : <PaperState error={letter.isError} closed={failure === "closed"} onRetry={() => letter.refetch()} preview={letters[index]} onPreviewExpired={onPreviewExpired} />}
          </div>
        </div>
      </div>
      {toast}
    </ScreenLayout>
    </div>
  );
}

