"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { MiloFace } from "@/seasons/ui/MiloFace";
import { Button } from "@/shared/ui";
import styles from "./ClosingMilo.module.css";

/**
 * C3 다 읽은 뒤 마무리 (#134). 섬이 전체로 물러난 뒤, 어두운 막 위 가운데에 마일로가 나와 말하듯 두 마디 해요(온보딩 마일로와 같은 모양).
 * 1. 기본 마일로: 「도착한 편지를 다 읽었어요! …」 → 막이나 「다음」을 누르면
 * 2. 웃는 마일로: 「…메리 크리스마스!」 + 「편지 모아 보고 저장하기」 · 「내 마일섬으로」 · 「관리 링크 새로 받기」
 * 글자가 다 나오기 전에 누르면 끝까지 바로 보여요. 동작 줄이기면 바로 다 보여요.
 * ScreenLayout 의 겹침 순서 밖(document.body)에 띄워 헤더 · 아래 버튼보다 위에 와요
 */
const LINES = [
  "도착한 편지를 다 읽었어요!\n다시 꺼내 보고 싶을 땐 언제든\n이 링크로 마일섬에 찾아와 주세요.",
  "마일로로 주고받은 마음이\n따뜻한 추억이 되었길 바라요.\n함께해 주셔서 감사해요.\n메리 크리스마스!",
] as const;

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (fn: () => void) => {
  const q = window.matchMedia(reducedQuery);
  q.addEventListener("change", fn);
  return () => q.removeEventListener("change", fn);
};

const CHAR_MS = 38;

/**
 * 한 글자씩. calm 이면 바로 다.
 * 타이머 한 번에 한 글자씩 늘리면 3D 섬이 무거운 폰에서는 타이머가 밀려 글자가 한참 늦게 나와요.
 * 그래서 시작한 뒤 흐른 시간으로 몇 글자까지 보일지 정해요(밀려도 따라잡아요)
 */
function useTyped(text: string, calm: boolean) {
  const [shown, setShown] = useState({ text, n: calm ? text.length : 0 });
  if (shown.text !== text) setShown({ text, n: calm ? text.length : 0 });
  const n = shown.text === text ? shown.n : 0;
  const full = n >= text.length;
  useEffect(() => {
    if (full) return;
    const from = performance.now();
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const due = Math.min(text.length, Math.floor((performance.now() - from) / CHAR_MS));
      setShown((s) => (s.text === text && s.n < due ? { text, n: due } : s));
      if (due < text.length) t = setTimeout(tick, CHAR_MS);
    };
    t = setTimeout(tick, CHAR_MS);
    return () => clearTimeout(t);
  }, [full, text]);
  return { typed: text.slice(0, n), done: n >= text.length, finish: () => setShown({ text, n: text.length }) };
}

/** hidden: 위에 다른 창이 떠 있는 동안 숨겨요(말풍선 글자 진행은 그대로 둬요) */
export function ClosingMilo({ onToLetters, onToMap, onRenew, hidden = false }: { onToLetters: () => void; onToMap: () => void; onRenew: () => void; hidden?: boolean }) {
  const calm = useSyncExternalStore(subscribeReduced, () => window.matchMedia(reducedQuery).matches, () => false);
  const [at, setAt] = useState(0);
  const { typed, done, finish } = useTyped(LINES[at], calm);
  const last = at === LINES.length - 1;
  const next = () => {
    if (!done) return finish();
    if (!last) setAt(at + 1);
  };
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={styles.layer} data-theme="map" role="dialog" aria-modal aria-label="마일로의 인사" hidden={hidden}>
      <button type="button" className={styles.dim} onClick={next} disabled={last && done} aria-label={done ? "다음" : "글자 모두 보기"} />
      <div className={styles.talk} onClick={next}>
        <div className={styles.miloWrap} data-step={at}>
          <span className={styles.halo} aria-hidden />
          {/* 표정이 바뀔 때 살짝 통 튀어요 */}
          <MiloFace key={at} size={132} smile={at === 1} className={styles.milo} label={at === 1 ? "웃는 마일로" : "마일로"} />
        </div>
        <div className={styles.bubble}>
          <p className={styles.line} aria-live="polite">
            {typed}
            <span className={styles.caret} data-done={done || undefined} aria-hidden />
          </p>
          <ol className={styles.dots} aria-hidden>
            {LINES.map((_, i) => <li key={i} data-on={i === at || undefined} />)}
          </ol>
        </div>
      </div>
      <div className={styles.actions} data-show={(last && done) || undefined}>
        {last ? (
          <>
            <Button className={styles.primary} onClick={onToLetters} disabled={!done}>편지 모아 보고 저장하기</Button>
            <Button variant="secondary" className={styles.ghost} onClick={onToMap} disabled={!done}>내 마일섬으로</Button>
            <Button variant="text" onClick={onRenew} disabled={!done}>관리 링크 새로 받기</Button>
          </>
        ) : (
          <Button variant="secondary" className={styles.ghost} onClick={next}>다음</Button>
        )}
      </div>
    </div>,
    document.body,
  );
}
