"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { Icon } from "@/shared/ui";
import { openFailure, useOpenLetter } from "../api/use-open-letter";
import { LetterPaper, type LetterPreview, PaperState } from "./LetterPaper";
import styles from "./LetterPopup.module.css";

/**
 * 개봉 뒤 지도에서 핀을 누르면 그 편지를 지도 위에 띄워요 (Figma 에 없는 화면, C2 편지지-v2 그대로).
 * - 받은 편지 전부를 편지 양옆의 「‹ ›」 로 돌려 봐요(끝에서 처음으로 이어져요. 편지 수는 안 보여요). 넘길 때마다 onFocus 로 알려서 지도가 그 편지의 위치로 가요
 * - 편지지는 아래쪽에 두고 핀이 위쪽에 보이게 해요(지도 확대가 팝업에 가려지지 않게)
 * - 여는 동안에도 핀 정보로 편지지를 먼저 그리고, 앞 · 뒤 편지 그림은 미리 받아 둬요. 본문은 미리 열지 않아요
 * - 바깥(딤) · Esc 로 닫아요(닫기 버튼은 없어요). 편지는 C06 과 같은 POST …/open (다시 열어도 같은 값)
 * - onFinish 가 있으면 12/25 처음 읽기(C06, #134): 처음부터 차례로 넘기고 끝에서 처음으로 이어지지 않아요.
 *   첫 편지는 「›」만, 그 뒤로 「‹ ›」. 오른쪽 위 「3/10」은 「›」로 넘어간 만큼(읽은 편지 수)만 늘어요.
 *   편지가 열리기 전에는 「›」를 막아요(서버가 하나씩 읽음으로 바꿔서, 건너뛰면 다 읽지 못해요). 마지막에서 「›」 → onFinish
 * - 가운데 편지(#167): 화면 전체가 스크롤 판이에요. 편지지는 화면 가운데쯤에서 시작해 아래로 이어지고, 손가락으로 올리면 편지지 전체가 올라가요(스크롤바 없음).
 *   「‹ ›」는 편지지 양옆, 편지지와 화면 끝 사이 가운데에 둬요
 */
/** 편지를 가운데에 띄울 때 MapScene focusFrame: 요정을 편지 위쪽 빈 곳에, 얼굴이 다 보이게 조금 덜 다가가요 (#134) */
export const LETTER_FOCUS_FRAME = { lift: 0.3, zoom: 3 };
/** 지도에서 다시 보기: 위 지역 이름 줄이 덮지 않게 요정을 조금 더 아래로 내려, 머리 위 닉네임까지 이름 줄과 편지지 사이 가운데에 와요 */
export const LETTER_REVIEW_FRAME = { lift: 0.2, zoom: 3 };

export function LetterPopup({ letters, start, onFocus, onClose, onSessionLost, onFinish, center = false, noRegion = false, onList }: {
  letters: (LetterPreview & { letterId: number })[];
  start: number; // 처음에 보여 줄 편지 (누른 핀)
  onFocus: (letterId: number) => void; // 지금 보는 편지가 바뀔 때 (지도를 그 위치로)
  onClose: () => void;
  onSessionLost: () => void;
  onFinish?: () => void; // 처음 읽기: 마지막 편지에서 「›」
  center?: boolean; // 다시 보기도 편지를 가운데에 · 「‹ ›」는 화면 양끝(처음 읽기와 같은 배치). 위 지역 이름 줄(ElfFocus)은 가리지 않아요
  noRegion?: boolean; // 편지지 보낸 곳 도장 빼기(프리소마)
  onList?: () => void; // 있으면 위 줄에 「목록으로」 · 「3/10」(지금 몇 통째)를 보여요(프리소마 받은 편지 목록)
}) {
  const n = letters.length;
  const reading = !!onFinish;
  const [index, setIndex] = useState(Math.min(start, n - 1));
  const [read, setRead] = useState(Math.min(start, n - 1) + 1); // 처음 읽기: 「›」로 닿은 만큼
  const current = letters[index] ?? null;
  const letter = useOpenLetter(current?.letterId ?? null);
  const many = n > 1;
  const failure = letter.isError ? openFailure(letter.error) : null;
  const ready = !!letter.data || letter.isError; // 못 연 편지도 넘길 수 있어요. 한 통 때문에 뒤 편지가 다 막히면 안 돼요
  const unopened = useRef(new Set<number>()); // 처음 읽기: 못 열고 넘긴 편지. 다시 열면 빠져요
  const move = (d: number) => {
    if (!reading) return setIndex((i) => (i + d + n) % n);
    if (d < 0) return setIndex((i) => Math.max(0, i - 1));
    if (!ready) return;
    if (index >= n - 1) return unopened.current.size ? onClose() : onFinish?.(); // 못 연 편지가 남았으면 다 읽은 게 아니에요 → C05 에서 다시 열어요
    setIndex(index + 1);
    setRead((r) => Math.max(r, index + 2));
  };
  const letterId = current?.letterId ?? null;
  const showPrev = reading ? index > 0 : many;
  const showNext = reading || many;
  const centered = reading || center;
  const popup = useRef<HTMLElement>(null);


  useEffect(() => {
    if (letterId !== null) onFocus(letterId);
    popup.current?.scrollTo({ top: 0 }); // 편지가 바뀌면 편지지 맨 위부터
  }, [letterId, onFocus]);

  // 12/25 처음 읽기에서 편지가 열리면 한 통에 한 번 letter_open (사진 주소 새로고침 재조회는 다시 세지 않아요). 지도에서 다시 보기는 세지 않아요
  const counted = useRef(new Set<number>());
  useEffect(() => {
    if (!reading || !letter.isSuccess || letterId === null || counted.current.has(letterId)) return;
    counted.current.add(letterId);
    track("letter_open");
  }, [reading, letter.isSuccess, letterId]);

  const opened = !!letter.data; // 사진 주소를 다시 받다가 실패한 편지는 이미 읽었어요
  useEffect(() => {
    if (letterId === null) return;
    if (opened) unopened.current.delete(letterId);
    else if (failure === "retry") unopened.current.add(letterId); // 다시 눌러도 안 열리는 편지(closed)는 세지 않아요. 세면 마무리로 못 가요
  }, [letterId, opened, failure]);

  useEffect(() => {
    if (failure === "session") onSessionLost(); // 쿠키가 사라졌어요 → 관리 링크로 되찾기(C09)
  }, [failure, onSessionLost]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (!many && !reading) return;
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- move 는 지금 칸 · 열림 상태를 써요
  }, [n, many, onClose, index, ready, reading]);

  return (
    <>
      <div className={styles.dim} data-below-top={(center && !reading) || undefined} onClick={reading ? undefined : onClose} aria-hidden />
      {(reading || onList) && (
        <div className={styles.bar}>
          <button type="button" className={styles.back} onClick={reading ? onClose : onList} aria-label={reading ? "그만 읽기" : "목록으로"}><Icon name="back" size={20} /></button>
          <p className={styles.counter} aria-live="polite" aria-label={`${n}통 중 ${reading ? read : index + 1}통째`}><b>{reading ? read : index + 1}</b>/{n}</p>
        </div>
      )}
      <section
        ref={popup} role="dialog" aria-modal aria-label="받은 편지" className={styles.popup} data-center={centered || undefined}
        data-below-top={(center && !reading) || undefined} data-theme="light"
        onClick={centered && !reading ? (e) => { if (e.target === e.currentTarget) onClose(); } : undefined} // 가운데 편지는 판이 딤을 덮어서, 편지지 바깥을 누르면 닫아요
      >
        {showPrev && !centered && (
          <button type="button" className={styles.arrow} onClick={() => move(-1)} aria-label="이전 편지">
            <Icon name="prev" size={20} />
          </button>
        )}
        <div key={letterId} className={styles.scroll}> {/* 편지가 바뀌면 스크롤도 맨 위로 */}
          {letter.data
            ? <LetterPaper letter={letter.data} onPhotoExpired={() => void letter.refetch()} noRegion={noRegion} />
            : <PaperState error={letter.isError} closed={failure === "closed"} onRetry={() => letter.refetch()} preview={current ?? undefined} noRegion={noRegion} />}
        </div>
        {showNext && !centered && (
          <button type="button" className={styles.arrow} onClick={() => move(1)} aria-label="다음 편지">
            <Icon name="chevron" size={20} />
          </button>
        )}
      </section>
      {/* 가운데 편지: 「‹ ›」는 편지 옆이 아니라 화면 양끝 */}
      {centered && showPrev && (
        <button type="button" className={styles.side} data-side="prev" onClick={() => move(-1)} aria-label="이전 편지">
          <Icon name="prev" size={20} />
        </button>
      )}
      {centered && showNext && (
        <button
          type="button" className={styles.side} data-side="next" data-next={reading || undefined} onClick={() => move(1)} disabled={reading && !ready}
          aria-label={reading && index >= n - 1 ? "다 읽었어요" : "다음 편지"}
        >
          <Icon name="chevron" size={20} />
        </button>
      )}
    </>
  );
}
