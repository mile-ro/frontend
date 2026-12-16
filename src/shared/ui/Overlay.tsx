"use client";

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { useBackToClose } from "@/shared/lib/back-to-close";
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

const CLOSE_MS = 200; // 닫힐 때 내려가는(사라지는) 시간. 예전에는 닫자마자 사라져서 툭 끊겨 보였어요
const DRAG_CLOSE_PX = 80; // 시트를 이만큼 끌어내리면 닫혀요

/** 닫힐 때도 잠깐 그려 두고(data-closing) 애니메이션이 끝나면 치워요. 모션 줄이기면 바로 치워요 */
function usePresence(open: boolean) {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open || !shown) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setShown(false), calm ? 0 : CLOSE_MS);
    return () => clearTimeout(t);
  }, [open, shown]);
  return { mounted: open || shown, closing: !open && shown };
}

/** 손잡이 · 제목 줄을 끌어내려 닫기. 손가락을 따라 내려가고, 덜 끌면 제자리로 돌아와요 */
function useDragToClose(onClose: () => void) {
  const drag = useRef<{ id: number; y: number } | null>(null);
  const [dy, setDy] = useState(0);
  return {
    dy,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        drag.current = { id: e.pointerId, y: e.clientY };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (drag.current?.id === e.pointerId) setDy(Math.max(0, e.clientY - drag.current.y));
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (drag.current?.id !== e.pointerId) return;
        const moved = e.clientY - drag.current.y;
        drag.current = null;
        setDy(0);
        if (moved > DRAG_CLOSE_PX) onClose();
      },
      onPointerCancel: () => { drag.current = null; setDy(0); },
    },
  };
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

/**
 * 모달이 열리면 패널로 포커스를 옮기고, 패널·딤을 뺀 나머지(배경)를 inert 로 막아요. 닫히면 원래 있던 곳으로 돌려놔요.
 * modal=false(딤 없는 시트)는 배경과 계속 상호작용하니 건드리지 않아요.
 */
function useModalFocus(open: boolean, modal: boolean, panel: RefObject<HTMLElement | null>, dim: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = panel.current;
    if (!open || !modal || !el) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const blocked: HTMLElement[] = [];
    for (let node: HTMLElement = el; node.parentElement; node = node.parentElement) {
      for (const sib of Array.from(node.parentElement.children)) {
        if (sib === node || sib === dim.current || !(sib instanceof HTMLElement) || sib.inert) continue;
        sib.inert = true;
        blocked.push(sib);
      }
    }
    el.focus({ preventScroll: true });
    return () => {
      blocked.forEach((b) => (b.inert = false));
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open, modal, panel, dim]);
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
 * 바텀시트 (#124 이름표 테마: 밤 유리 + 금테, data-theme="plate"). 섬 · 편지 쓰기 · 첫 화면 어디서나 같은 모양이에요.
 * - 열릴 때 올라오고 닫힐 때 내려가요. 손잡이 · 제목 줄을 끌어내려도 닫혀요(dim 이 있는 시트만)
 * - dim=false 면 딤 없이 뒤가 비쳐요 (C01 방문자 시트)
 */
export function BottomSheet({ open, onClose, dim = true, label, children, className }: OverlayProps & { dim?: boolean; label: string }) {
  useEscape(open, onClose);
  useBackToClose(open && dim, onClose); // 딤 없는 시트(C01 방문자)는 늘 떠 있는 화면이라 뒤로 가기를 막지 않아요
  const closeFromDim = useGuardedClose(open, onClose);
  const panel = useRef<HTMLElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  useModalFocus(open, dim, panel, dimRef);
  const { mounted, closing } = usePresence(open);
  const { dy, handlers } = useDragToClose(onClose);
  if (!mounted) return null;
  return (
    <>
      {dim && <div ref={dimRef} className={styles.dim} data-closing={closing || undefined} onClick={closeFromDim} aria-hidden />}
      <section
        ref={panel} tabIndex={-1} role="dialog" aria-modal={dim} aria-label={label} data-theme="plate"
        data-closing={closing || undefined} data-dragging={dy > 0 || undefined}
        className={cx(styles.strong, styles.sheet, className)}
        style={dy > 0 ? { transform: `translate(-50%, ${dy}px)` } : undefined}
      >
        <div className={styles.grip} {...(dim ? handlers : {})} aria-hidden><div className={styles.handle} /></div>
        {children}
      </section>
    </>
  );
}

/** 센터 모달. 되돌릴 수 없는 확인과 안내에만 (폭 311). art 는 제목 위 그림 자리(A4 · A5 · A8). 시트와 같은 이름표 테마예요 */
export function Dialog({ open, onClose, title, description, art, children, className }: OverlayProps & { title: ReactNode; description?: ReactNode; art?: ReactNode }) {
  useEscape(open, onClose);
  useBackToClose(open, onClose);
  const id = useId();
  const closeFromDim = useGuardedClose(open, onClose);
  const panel = useRef<HTMLElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  useModalFocus(open, true, panel, dimRef);
  const { mounted, closing } = usePresence(open);
  if (!mounted) return null;
  return (
    <>
      <div ref={dimRef} className={styles.dim} data-closing={closing || undefined} onClick={closeFromDim} aria-hidden />
      <section ref={panel} tabIndex={-1} role="alertdialog" aria-modal aria-labelledby={id} data-theme="plate" data-closing={closing || undefined} className={cx(styles.strong, styles.dialog, className)}>
        {art && <div className={styles.art} aria-hidden>{art}</div>}
        <div className={styles.head}>
          <h2 id={id} className={styles.title}>{title}</h2>
          {description && <p className={styles.desc}>{description}</p>}
        </div>
        {children}
      </section>
    </>
  );
}
