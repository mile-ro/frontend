"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { openFailure, useOpenLetter } from "../api/use-open-letter";
import { LetterPaper, type LetterPreview, PaperState, usePreloadNeighbors } from "./LetterPaper";
import styles from "./LetterPopup.module.css";

/**
 * 개봉 뒤 지도에서 핀을 누르면 그 편지를 지도 위에 띄워요 (Figma 에 없는 화면, C2 편지지-v2 그대로).
 * - 받은 편지 전부를 편지 양옆의 「‹ ›」 로 돌려 봐요(끝에서 처음으로 이어져요. 편지 수는 안 보여요). 넘길 때마다 onFocus 로 알려서 지도가 그 편지의 위치로 가요
 * - 편지지는 아래쪽에 두고 핀이 위쪽에 보이게 해요(지도 확대가 팝업에 가려지지 않게)
 * - 여는 동안에도 핀 정보로 편지지를 먼저 그리고, 앞 · 뒤 편지 그림은 미리 받아 둬요. 본문은 미리 열지 않아요
 * - 바깥(딤) · Esc 로 닫아요(닫기 버튼은 없어요). 편지는 C06 과 같은 POST …/open (다시 열어도 같은 값)
 */
export function LetterPopup({ letters, start, onFocus, onClose, onSessionLost, onPreviewExpired }: {
  letters: (LetterPreview & { letterId: number })[];
  start: number; // 처음에 보여 줄 편지 (누른 핀)
  onFocus: (letterId: number) => void; // 지금 보는 편지가 바뀔 때 (지도를 그 위치로)
  onClose: () => void;
  onSessionLost: () => void;
  onPreviewExpired: () => void; // 핀의 스티커 주소가 만료됐어요 → 마일맵을 다시 받아요
}) {
  const n = letters.length;
  const [index, setIndex] = useState(Math.min(start, n - 1));
  const current = letters[index] ?? null;
  const letter = useOpenLetter(current?.letterId ?? null);
  const many = n > 1;
  const failure = letter.isError ? openFailure(letter.error) : null;
  const move = (d: number) => setIndex((i) => (i + d + n) % n);
  const letterId = current?.letterId ?? null;

  usePreloadNeighbors(letters, index, true);

  useEffect(() => {
    if (letterId !== null) onFocus(letterId);
  }, [letterId, onFocus]);

  useEffect(() => {
    if (failure === "session") onSessionLost(); // 쿠키가 사라졌어요 → 관리 링크로 되찾기(C09)
  }, [failure, onSessionLost]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (!many) return;
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- move 는 n 만 써요
  }, [n, many, onClose]);

  return (
    <>
      <div className={styles.dim} onClick={onClose} aria-hidden />
      <section role="dialog" aria-modal aria-label="받은 편지" className={styles.popup} data-theme="light">
        {many && (
          <button type="button" className={styles.arrow} onClick={() => move(-1)} aria-label="이전 편지">
            <Icon name="prev" size={20} />
          </button>
        )}
        <div key={letterId} className={styles.scroll}> {/* 편지가 바뀌면 스크롤도 맨 위로 */}
          {letter.data
            ? <LetterPaper letter={letter.data} onPhotoExpired={() => void letter.refetch()} />
            : <PaperState error={letter.isError} closed={failure === "closed"} onRetry={() => letter.refetch()} preview={current ?? undefined} onPreviewExpired={onPreviewExpired} />}
        </div>
        {many && (
          <button type="button" className={styles.arrow} onClick={() => move(1)} aria-label="다음 편지">
            <Icon name="chevron" size={20} />
          </button>
        )}
      </section>
    </>
  );
}
