"use client";

import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";

const SLOP = 6; // 이만큼 움직여야 끌기예요. 그 전에는 버튼 누르기
const FLICK = 0.4; // px/ms. 짧게 튕겨도 그 방향으로 접고 펴요

/**
 * 아래 판을 끌어서 접고 펴요. 끄는 동안 --open(1 펼침 ~ 0 접힘)과 같은 값의 --open-rows(1fr ~ 0fr. calc 에서는 fr 를 못 써서 따로 둬요)가
 * 손가락을 따라가고, 놓으면 가까운 쪽으로 붙어요.
 * foldable 이 아니면 늘 펼쳐 둬요. 접히는 부분에는 data-fold 를 붙이고 내용을 한 겹 감싸요. 얼마나 끌어야 다 접히는지를 그 높이로 재요
 */
export function useFoldPanel(foldable: boolean) {
  const [unfolded, setOpen] = useState(true);
  const open = !foldable || unfolded;
  const [dragOpen, setDragOpen] = useState<number | null>(null); // 끄는 중의 --open
  const dragged = useRef(false); // 끌고 놓은 자리에 버튼이 있어도 눌린 걸로 치지 않게

  const onPointerDown = (down: ReactPointerEvent<HTMLElement>) => {
    if (!foldable || !down.isPrimary || down.button !== 0) return;
    dragged.current = false;
    const from = open ? 1 : 0;
    const room = Math.max(1, [...down.currentTarget.querySelectorAll("[data-fold]")].reduce((sum, el) => sum + (el.firstElementChild?.scrollHeight ?? 0), 0));
    let startY = down.clientY, lastY = startY, lastT = down.timeStamp, speed = 0, now = from;

    // 접힌 판은 낮아서 손가락이 금방 판 밖으로 나가요. 그래서 움직임은 window 에서 받아요
    const stop = new AbortController();
    const move = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      if (!dragged.current) {
        if (Math.abs(e.clientY - startY) < SLOP) return;
        dragged.current = true;
        startY += Math.sign(e.clientY - startY) * SLOP; // 문턱만큼 튀지 않게
      }
      const dt = e.timeStamp - lastT;
      if (dt > 0) speed = (e.clientY - lastY) / dt;
      lastY = e.clientY;
      lastT = e.timeStamp;
      now = Math.min(1, Math.max(0, from - (e.clientY - startY) / room));
      setDragOpen(now);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      stop.abort();
      if (!dragged.current) return;
      const flicked = e.timeStamp - lastT < 80 && Math.abs(speed) > FLICK; // 멈췄다 놓으면 튕긴 게 아니에요
      setOpen(flicked ? speed < 0 : now > 0.5);
      setDragOpen(null);
    };
    window.addEventListener("pointermove", move, { signal: stop.signal });
    window.addEventListener("pointerup", end, { signal: stop.signal });
    window.addEventListener("pointercancel", end, { signal: stop.signal });
  };

  const shown = dragOpen ?? (open ? 1 : 0);
  return {
    open,
    setOpen,
    panelProps: {
      "data-dragging": dragOpen !== null || undefined,
      style: { "--open": shown, "--open-rows": `${shown}fr` } as CSSProperties,
      onPointerDown,
      onClickCapture: (e: MouseEvent) => {
        if (!dragged.current || e.detail === 0) return; // detail 0 은 키보드 · 화면 읽기로 누른 거예요. 끌기와 상관없어서 막지 않아요
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}
