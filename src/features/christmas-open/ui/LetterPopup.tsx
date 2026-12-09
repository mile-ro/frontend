"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/shared/ui";
import { openFailure, useOpenLetter } from "../api/use-open-letter";
import { LetterPaper, PaperState } from "./LetterPaper";
import styles from "./LetterPopup.module.css";

/**
 * 개봉 뒤 지도에서 핀을 누르면 그 편지를 지도 위에 띄워요 (Figma 에 없는 화면, C2 편지지-v2 그대로).
 * - 핀 하나 = 편지 한 통이에요(같은 구 편지도 지도에서 흩어 둬요). 여러 통을 넘기면 「‹ 1 / 3 ›」 으로 넘겨요
 * - 바깥(딤) · 「닫기」 · Esc 로 닫아요. 편지는 C06 과 같은 POST …/open (다시 열어도 같은 값)
 */
export function LetterPopup({ letterIds, onClose, onSessionLost }: { letterIds: number[]; onClose: () => void; onSessionLost: () => void }) {
  const [index, setIndex] = useState(0);
  const letter = useOpenLetter(letterIds[index] ?? null);
  const many = letterIds.length > 1;
  const failure = letter.isError ? openFailure(letter.error) : null;

  useEffect(() => {
    if (failure === "session") onSessionLost(); // 쿠키가 사라졌어요 → 관리 링크로 되찾기(C09)
  }, [failure, onSessionLost]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIndex((i) => Math.min(letterIds.length - 1, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [letterIds.length, onClose]);

  return (
    <>
      <div className={styles.dim} onClick={onClose} aria-hidden />
      <section role="dialog" aria-modal aria-label="받은 편지" className={styles.popup} data-theme="light">
        <div className={styles.scroll}>
          {letter.data ? <LetterPaper letter={letter.data} onPhotoExpired={() => void letter.refetch()} /> : <PaperState error={letter.isError} closed={failure === "closed"} onRetry={() => letter.refetch()} />}
        </div>
        <div className={styles.bar}>
          {many && (
            <div className={styles.pager}>
              <button type="button" className={styles.arrow} onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label="이전 편지">
                <Icon name="prev" size={20} />
              </button>
              <span className={styles.count} aria-live="polite">{index + 1} / {letterIds.length}</span>
              <button type="button" className={styles.arrow} onClick={() => setIndex(index + 1)} disabled={index + 1 >= letterIds.length} aria-label="다음 편지">
                <Icon name="chevron" size={20} />
              </button>
            </div>
          )}
          <button type="button" className={styles.close} onClick={onClose}>닫기</button>
        </div>
      </section>
    </>
  );
}
