"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LETTER_MAX_LENGTH } from "@/entities/letter/model";
import { Button, Icon, ScreenLayout, TopBar } from "@/shared/ui";
import type { SaveStatus } from "../lib/save-status";
import styles from "./LetterComposeStep.module.css";

/**
 * C02 편지 쓰기 (Figma v3.3 3293:50709). 편지지 한 장: To. 주인 → 본문(줄 노트) → 사진 칸 → From. 닉네임 · 다시 뽑기.
 * 화면만 그려요. 초안 · 자동 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 * - 닉네임은 서버가 준 이름 그대로 (풀 25개에서 무작위, 번호 없음)
 * - 사진 칸은 photo 슬롯으로 받아요 (LetterPhoto)
 */
export function LetterComposeStep({
  to, nickname, content, onContentChange, onReroll, rerolling, photo, notice, onBack, onDone, doneBlocked, saveStatus, onRetrySave, toast,
}: {
  to: string;
  nickname: string;
  content: string;
  onContentChange: (content: string) => void;
  onReroll: () => void;
  rerolling: boolean;
  photo: ReactNode;
  notice?: ReactNode;
  onBack: () => void;
  onDone: () => void;
  doneBlocked: boolean; // 본문이 비었으면 누를 때 토스트로 이유를 알려요
  saveStatus: SaveStatus; // 임시저장 표시: 저장됨 · 저장 중 · 저장 실패(다시 시도)
  onRetrySave: () => void;
  toast: ReactNode;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current; // 줄이 늘면 편지지도 같이 길어져요 (안에서 스크롤하지 않게)
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [content]);

  return (
    <ScreenLayout
      background={<div className={styles.glow} />}
      top={<TopBar onBack={onBack} title={`${to}에게`} />}
      cta={
        <>
          {toast}
          <Button onClick={onDone} aria-disabled={doneBlocked || undefined}>다 썼어요</Button>
        </>
      }
    >
      <article className={styles.paper}>
        <div className={styles.stripe} aria-hidden />
        <div className={styles.inner}>
          <header>
            <p className={styles.to}>To. {to}</p>
            <p className={styles.opens}>12.25에 열려요</p>
          </header>
          <textarea
            aria-label={`${to}에게 쓸 편지`}
            ref={area}
            className={styles.body}
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            maxLength={LETTER_MAX_LENGTH}
            rows={5}
            placeholder={`${to}에게 하고 싶은 말을 적어 주세요`}
          />
          {photo}
          <footer className={styles.from}>
            <p className={styles.nickname}>From. {nickname}</p>
            <button type="button" className={styles.reroll} onClick={onReroll} aria-busy={rerolling || undefined}>
              <Icon name="shuffle" size={14} />
              다시 뽑기
            </button>
          </footer>
        </div>
      </article>
      <div className={styles.meta}>
        <p className={styles.count} aria-live="polite">{content.length} / {LETTER_MAX_LENGTH}</p>
        <p className={styles.save} data-status={saveStatus} role="status">
          {saveStatus === "saving" && "저장 중…"}
          {saveStatus === "saved" && "저장됨"}
          {saveStatus === "error" && (
            <>
              저장하지 못했어요 <button type="button" onClick={onRetrySave}>다시 시도</button>
            </>
          )}
        </p>
        {notice && <p className={styles.notice}>{notice}</p>}
      </div>
    </ScreenLayout>
  );
}
