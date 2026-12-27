"use client";

import { useLayoutEffect, useRef } from "react";
import { LetterSheet, letterText } from "@/entities/letter/ui/LetterSheet";
import { MILO_OUTFITS, type MiloOutfitCode } from "@/seasons/christmas/objects";
import { BottomSheet, Button, Chip } from "@/shared/ui";
import styles from "./PresomaWriteSheet.module.css";

/**
 * 프리소마 쓰기 모달(#221). 편지지는 지금 편지 읽기와 같은 LetterSheet, 마일로 옷 5종 중 하나를 고르면 편지지가 바뀌어요.
 * From. 은 내 캐릭터 이름으로 고정이에요. 멘토님 · 운영진에게는 한 줄(oneLine)만 써요.
 * 쓰던 글 · 고른 편지지는 부르는 쪽이 들고 있어서 닫았다 열어도 남아요. 사진 첨부는 없어요(시안)
 */
export function PresomaWriteSheet({ open, to, from, max, oneLine, content, onContent, paper, onPaper, sending, error, onSend, onClose }: {
  open: boolean;
  to: string;
  from: string;
  max: number;
  oneLine: boolean;
  content: string;
  onContent: (content: string) => void;
  paper: MiloOutfitCode;
  onPaper: (paper: MiloOutfitCode) => void;
  sending: boolean;
  error: string | null;
  onSend: () => void;
  onClose: () => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current; // 줄이 늘면 편지지도 같이 길어져요
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [content, open]);
  const empty = !content.trim();
  const label = `${to}에게 쓸 편지`;
  const placeholder = oneLine ? `${to}에게 한마디 (${max}자)` : `${to}에게 하고 싶은 말을 적어 주세요`;

  return (
    <BottomSheet open={open} onClose={onClose} label={`${to}에게 편지 쓰기`} className={styles.sheet}>
      <div className={styles.papers} role="radiogroup" aria-label="편지지">
        {MILO_OUTFITS.map((o) => (
          <Chip key={o.code} role="radio" aria-checked={paper === o.code} className={styles.paper} data-on={paper === o.code || undefined} onClick={() => onPaper(o.code)}>
            {o.label}
          </Chip>
        ))}
      </div>
      <LetterSheet paper={paper}>
        <p className={`${letterText.letter} ${letterText.to}`}>To. {to}</p>
        {oneLine ? (
          <input
            aria-label={label}
            className={`${letterText.letter} ${letterText.lined} ${styles.body}`}
            value={content}
            onChange={(e) => onContent(e.target.value.replace(/\s*\n\s*/g, " "))}
            maxLength={max}
            placeholder={placeholder}
            enterKeyHint="done"
          />
        ) : (
          <textarea
            ref={area}
            aria-label={label}
            className={`${letterText.letter} ${letterText.lined} ${styles.body}`}
            value={content}
            onChange={(e) => onContent(e.target.value)}
            maxLength={max}
            rows={4}
            placeholder={placeholder}
          />
        )}
        <p className={styles.count} aria-live="polite">{content.length} / {max}</p>
        <p className={`${letterText.letter} ${letterText.from}`}>From. {from}</p>
      </LetterSheet>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <p className={styles.note}>전달한 뒤에는 고칠 수 없어요. 12월 29일 0시에 {to}님만 열어볼 수 있어요</p>
      <Button onClick={onSend} aria-disabled={empty || sending || undefined} disabled={empty || sending}>{sending ? "전달하는 중" : "전달하기"}</Button>
    </BottomSheet>
  );
}
