"use client";

import { useEffect, useState } from "react";

const KEYBOARD_PX = 150; // 화면이 이만큼 넘게 줄면 키보드가 올라온 걸로 봐요

/**
 * 휴대폰 키보드가 올라와 있는지와 지금 보이는 높이(px).
 * - 안드로이드 · 인앱 WebView: 키보드가 화면 자체를 줄여요(innerHeight 가 줄어요)
 * - iOS: 화면 높이는 그대로고 보이는 영역(visualViewport)만 줄어요
 * 「글 입력 칸에 포커스가 있고, 보이는 높이가 키보드 없을 때보다 많이 줄었을 때」 열렸다고 보고, 높이가 돌아오면 닫혔다고 봐요.
 * 데스크톱처럼 키보드가 없으면 포커스만으로는 열렸다고 보지 않아요
 */
// top · bottom: 보이는 영역의 위 · 아래 끝(position: fixed 기준 px). iOS 는 입력 칸을 보이게 하려고 보이는 영역을 밀어 올려서 top 이 0 보다 커요
type Keyboard = { open: boolean; height: number | null; top: number | null; bottom: number | null };

export function useKeyboard(): Keyboard {
  const [state, setState] = useState<Keyboard>({ open: false, height: null, top: null, bottom: null });
  useEffect(() => {
    const vv = window.visualViewport;
    let full = Math.max(window.innerHeight, vv?.height ?? 0); // 키보드가 없을 때의 높이
    let open = false;
    const update = () => {
      const h = vv?.height ?? window.innerHeight;
      const el = document.activeElement;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      if (!open && !typing) full = Math.max(full, window.innerHeight, h);
      // 여는 건 입력 칸에 포커스가 있을 때만. 닫는 건 높이가 실제로 돌아왔을 때(목록을 누르는 순간 포커스가 빠져도 화면이 바로 튀지 않게)
      open = (typing || open) && full - h > KEYBOARD_PX;
      const height = open ? Math.round(h) : null;
      const top = open ? Math.round(vv?.offsetTop ?? 0) : null;
      const bottom = top === null ? null : top + Math.round(h);
      setState((s) => (s.open === open && s.height === height && s.top === top && s.bottom === bottom ? s : { open, height, top, bottom }));
    };
    const onRotate = () => { full = 0; open = false; window.setTimeout(() => { full = Math.max(window.innerHeight, vv?.height ?? 0); update(); }, 300); };
    // 포커스 직후에는 키보드가 아직 올라오는 중이라 조금 뒤에 한 번 더 봐요
    const onFocus = () => { update(); window.setTimeout(update, 350); };
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update); // iOS 는 입력 칸을 보이게 하려고 보이는 영역을 밀어 올려요
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", onRotate);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onFocus);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", onRotate);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onFocus);
    };
  }, []);
  return state;
}
