"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./Overlay.module.css";
import { cx } from "./cx";

type OverlayProps = { open: boolean; onClose: () => void; children: ReactNode; className?: string };

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

const OPEN_GUARD_MS = 300; // 팝업을 연 버튼을 두 번 누르면 두 번째 클릭이 딤에 닿아 바로 닫혀서, 연 직후엔 딤 클릭을 무시해요

/** 열린 뒤 OPEN_GUARD_MS 안의 딤 클릭은 무시하고 닫아요 */
function useGuardedClose(open: boolean, onClose: () => void) {
  const openedAt = useRef(0);
  useEffect(() => {
    if (open) openedAt.current = performance.now();
  }, [open]);
  return () => {
    if (performance.now() - openedAt.current >= OPEN_GUARD_MS) onClose();
  };
}

/** 제목 + 설명. 줄바꿈(\n)은 그대로 보여요 */
export function SheetHead({ title, description, center }: { title: ReactNode; description?: ReactNode; center?: boolean }) {
  return (
    <div className={styles.head} style={center ? undefined : { textAlign: "left" }}>
      <h2 className={styles.title}>{title}</h2>
      {description && <p className={styles.desc}>{description}</p>}
    </div>
  );
}

/** 버튼 줄. 두 개는 가로, stack 이면 세로 (Neutral + Text 같은 조합) */
export function SheetActions({ stack, children }: { stack?: boolean; children: ReactNode }) {
  return <div className={styles.actions} data-stack={stack || undefined}>{children}</div>;
}

/**
 * 바텀시트 (Glass Strong · 윗변 24 · 손잡이). 지도 위에서도 라이트로 떠요(data-theme="light").
 * dim=false 면 딤 없이 뒤가 비쳐요 (C01 방문자 시트).
 */
export function BottomSheet({ open, onClose, dim = true, label, children, className }: OverlayProps & { dim?: boolean; label: string }) {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <>
      {dim && <div className={styles.dim} onClick={onClose} aria-hidden />}
      <section role="dialog" aria-modal={dim} aria-label={label} data-theme="light" className={cx(styles.strong, styles.sheet, className)}>
        <div className={styles.handle} aria-hidden />
        {children}
      </section>
    </>
  );
}

/** 센터 모달. 되돌릴 수 없는 확인과 안내에만 (폭 311 · 모서리 20) */
export function Dialog({ open, onClose, title, description, children, className }: OverlayProps & { title: ReactNode; description?: ReactNode }) {
  useEscape(open, onClose);
  const id = useId();
  const closeFromDim = useGuardedClose(open, onClose);
  if (!open) return null;
  return (
    <>
      <div className={styles.dim} onClick={closeFromDim} aria-hidden />
      <section role="alertdialog" aria-modal aria-labelledby={id} data-theme="light" className={cx(styles.strong, styles.dialog, className)}>
        <div className={styles.head}>
          <h2 id={id} className={styles.title}>{title}</h2>
          {description && <p className={styles.desc}>{description}</p>}
        </div>
        {children}
      </section>
    </>
  );
}
