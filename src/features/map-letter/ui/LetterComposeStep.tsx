"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LETTER_MAX_LENGTH } from "@/entities/letter/model";
import type { EnvelopeChoice } from "@/seasons/christmas/objects";
import { Button, Icon, RemoteImage, ScreenLayout, TopBar } from "@/shared/ui";
import type { SaveStatus } from "../lib/save-status";
import styles from "./LetterComposeStep.module.css";

/**
 * B5 편지 쓰기 (Figma 3434:16903 · 편지지-v2 3454:20945). 앞 단계에서 고른 오브제의 편지지가 자동으로 나와요.
 * 편지지 한 장: 오브제 그림 → 출발 지역 → To. 주인 → 본문 → 글자 수 → 사진 칸 → From. 닉네임.
 * - paper: 오브제 code 또는 PHOTO(내 사진 스티커 편지지). 테두리 색은 theme.css --letter-frame-*
 * - 화면만 그려요. 초안 · 자동 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 * - 사진 칸은 photo 슬롯으로 받아요 (LetterPhoto)
 */
export function LetterComposeStep({
  to, nickname, paper, art, onArtExpired, region, content, onContentChange, photo, notice, onBack, onDone, doneBlocked, saveStatus, onRetrySave, toast,
}: {
  to: string;
  nickname: string;
  paper: EnvelopeChoice;
  art: string; // 편지지 위 오브제 · 스티커 그림
  onArtExpired?: () => void;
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
      backdrop="paper-dots"
      top={<TopBar onBack={onBack} title={`${to}에게`} />}
      cta={
        <>
          {toast}
          <Button onClick={onDone} aria-disabled={doneBlocked || undefined}>다 썼어요</Button>
        </>
      }
    >
      <article className={styles.paper} data-paper={paper}>
        <div className={styles.sheet}>
          <header className={styles.head}>
            <span className={styles.art} aria-hidden>
              <RemoteImage src={art} alt="" draggable={false} onExpired={onArtExpired} />
            </span>
            {region && <p className={styles.region}><Icon name="pin" size={12} />{region}</p>}
          </header>
          <p className={`${styles.letter} ${styles.to}`}>To. {to}</p>
          <textarea
            aria-label={`${to}에게 쓸 편지`}
            ref={area}
            className={`${styles.letter} ${styles.body}`}
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            maxLength={LETTER_MAX_LENGTH}
            rows={4}
            placeholder={`${to}에게 하고 싶은 말을 적어 주세요`}
          />
          <p className={styles.count} aria-live="polite">{content.length} / {LETTER_MAX_LENGTH}</p>
          {photo}
          <p className={`${styles.letter} ${styles.from}`}>From. {nickname}</p>
        </div>
      </article>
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
