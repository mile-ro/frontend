"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LETTER_MAX_LENGTH } from "@/entities/letter/model";
import { LetterSheet, letterText } from "@/entities/letter/ui/LetterSheet";
import type { MiloOutfitCode } from "@/seasons/christmas/objects";
import { Button, ScreenLayout, TopBar } from "@/shared/ui";
import type { SaveStatus } from "../lib/save-status";
import styles from "./LetterComposeStep.module.css";

/**
 * B5 편지 쓰기 (#106). 앞 단계에서 고른 마일로 옷의 크리스마스 편지지가 자동으로 나와요(마일로 · 산타 · 눈사람 · 루돌프 · 붕어빵).
 * 뒤에는 3D 무대가 그대로 있고, 마일로가 화면 위에서 편지지 너머로 내다봐요. 편지지는 아래에서 살짝 넘어오듯 들어와요.
 * 편지지 한 장: 출발 지역 소인 → To. 주인 → 본문(줄 노트) → 글자 수 → 사진 칸 → From. 닉네임. 글씨는 모두 도스이야기.
 * - paper: 마일로 옷 code (objects.ts letterPaper). 모양은 entities/letter/ui/LetterSheet
 * - 화면만 그려요. 초안 · 자동 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 * - 사진 칸은 photo 슬롯으로 받아요 (LetterPhoto)
 */
export function LetterComposeStep({
  to, nickname, paper, region, content, onContentChange, photo, notice, onBack, onDone, doneBlocked, saveStatus, onRetrySave, toast,
}: {
  to: string;
  nickname: string;
  paper: MiloOutfitCode;
  region: string | null; // 출발 지역 이름 ("서울 마포구")
  content: string;
  onContentChange: (content: string) => void;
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
      theme="stage"
      top={<TopBar onBack={onBack} title={`${to}에게`} />}
      cta={
        <>
          {toast}
          <Button onClick={onDone} aria-disabled={doneBlocked || undefined}>다 썼어요</Button>
        </>
      }
    >
      <div className={styles.sheetIn}>
      <LetterSheet paper={paper} region={region}>
        <p className={`${letterText.letter} ${letterText.to}`}>To. {to}</p>
        <textarea
          aria-label={`${to}에게 쓸 편지`}
          ref={area}
          className={`${letterText.letter} ${letterText.lined} ${styles.body}`}
          value={content}
          onChange={(e) => onContentChange(e.target.value)}
          maxLength={LETTER_MAX_LENGTH}
          rows={4}
          placeholder={`${to}에게 하고 싶은 말을 적어 주세요`}
        />
        <p className={styles.count} aria-live="polite">{content.length} / {LETTER_MAX_LENGTH}</p>
        {photo}
        <p className={`${letterText.letter} ${letterText.from}`}>From. {nickname}</p>
      </LetterSheet>
      </div>
      <div className={styles.meta}>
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
