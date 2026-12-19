"use client";

import { useEffect, useRef } from "react";

/**
 * 시트 · 모달 · 전체 화면 뷰어가 열려 있을 때 뒤로 가기(안드로이드 뒤로 키 · 아이폰 스와이프 · 브라우저 뒤로)를 누르면
 * 페이지를 떠나지 않고 그 창만 닫아요. 인스타 · 카톡 인앱에서 뒤로 가기로 인앱 브라우저가 닫히는 걸 막아요.
 *
 * - 열릴 때 같은 주소로 history 한 칸을 쌓고(state 에 overlayKey), 뒤로 가면 onBack 을 불러요.
 *   onBack 이 닫지 않으면(관리 링크 시트처럼 복사 전엔 못 닫는 창) 한 칸을 다시 쌓아서 다음 뒤로 가기도 막아요.
 * - 버튼 · 딤 · Esc 로 닫히면 쌓아 둔 한 칸을 history.back() 으로 걷어요. 이 popstate 는 우리가 낸 거라
 *   Next 라우터와 다른 화면의 popstate 처리(쓰기 단계 등)에 가지 않게 여기서 멈춰요.
 * - 걷는 중에 다른 창이 열리면(메뉴 → 새로 받기 확인처럼 닫고 바로 여는 경우) 걷기가 끝난 뒤에 쌓아요.
 * - 걷기 전에 그 칸의 주소가 바뀌었으면(router.replace 로 ?new=1 지우기 등) 걷은 뒤 아래 칸에 그대로 옮겨요.
 * - 걷기가 끝났다는 popstate 가 1초 안에 안 오면(이동이 끼어들어 취소되는 등) 기다리기를 풀고 이어서 진행해요.
 *   안 그러면 기다리던 일(「나갈게요」 나가기 · 주소 정리)이 영영 안 돼요.
 * - 창이 겹쳐 있으면(공유 화면 → 인스타 안내 → 캡처) 뒤로 한 번에 맨 위 창 하나만 닫아요. stack 이 쌓인 순서예요.
 */
const stack: string[] = []; // 지금 history 에 칸이 있는 창들 (아래 → 위)
function unstack(key: string) {
  const at = stack.indexOf(key);
  if (at >= 0) stack.splice(at, 1);
}
let pendingBacks = 0;
let carry: { url: string; state: Record<string, unknown> } | null = null; // 걷은 칸의 마지막 주소 · state
const waiting: Array<() => void> = [];
const BACK_TIMEOUT_MS = 1000;
let fallback: ReturnType<typeof setTimeout> | undefined;

function flush() {
  clearTimeout(fallback);
  fallback = undefined;
  waiting.splice(0).forEach((fn) => fn());
}
let installed = false;

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  // capture 라서 Next 라우터의 popstate 보다 먼저 받아요
  window.addEventListener("popstate", (e) => {
    if (pendingBacks === 0) return;
    pendingBacks--;
    e.stopImmediatePropagation();
    if (carry && carry.url !== window.location.href) {
      const { overlayKey: _drop, ...rest } = carry.state; // eslint-disable-line @typescript-eslint/no-unused-vars
      window.history.replaceState(rest, "", carry.url);
    }
    carry = null;
    if (pendingBacks === 0) flush();
  }, { capture: true });
}

/** 걷는 중인 history 칸이 있으면 다 걷은 뒤에, 없으면 바로 */
function afterHistory(fn: () => void) {
  if (pendingBacks > 0) waiting.push(fn);
  else fn();
}

/**
 * 창을 닫고 바로 이동(router.replace · router.back · 주소 바꾸기)할 때 써요. 닫힌 창의 history 칸을 걷은 뒤에 이동해서,
 * 이동이 그 칸에 덮이거나 뒤로 가기가 두 번 겹치지 않아요.
 * 닫힌 창의 정리(useEffect cleanup)는 setTimeout 보다 늦게 돌 수도 있어서, 그 정리가 돌 때까지 맡아 뒀다가 넘겨요
 */
const afterClose: Array<() => void> = [];
let afterCloseTimer: ReturnType<typeof setTimeout> | undefined;
function releaseAfterClose() {
  clearTimeout(afterCloseTimer);
  afterCloseTimer = undefined;
  afterClose.splice(0).forEach(afterHistory);
}
export function afterOverlayClose(fn: () => void) {
  afterClose.push(fn);
  clearTimeout(afterCloseTimer);
  afterCloseTimer = setTimeout(releaseAfterClose, 300); // 닫힌 창이 없었던 경우를 위한 안전장치
}

export function useBackToClose(open: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);
  const openRef = useRef(open);
  useEffect(() => {
    onBackRef.current = onBack;
    openRef.current = open;
  });

  useEffect(() => {
    if (!open) return;
    install();
    const key = Math.random().toString(36).slice(2);
    let alive = true;
    let pushed = false; // 지금 history 맨 위에 우리 칸이 있어요
    const push = () => afterHistory(() => {
      if (!alive || pushed) return;
      window.history.pushState({ ...window.history.state, overlayKey: key }, "");
      pushed = true;
      stack.push(key);
    });
    const onPop = () => {
      if (!pushed || stack.indexOf(window.history.state?.overlayKey) >= stack.indexOf(key)) return; // 위에 쌓인 다른 창이 닫힌 거예요
      pushed = false;
      unstack(key);
      onBackRef.current();
      setTimeout(() => { if (alive && openRef.current) push(); }, 50); // 안 닫혔으면 다시 막아요
    };
    push();
    window.addEventListener("popstate", onPop);
    return () => {
      alive = false;
      unstack(key);
      window.removeEventListener("popstate", onPop);
      // 맡아 둔 이동은 아래에서 칸 걷기를 시작한 다음에 넘겨요
      if (pushed && window.history.state?.overlayKey === key) {
        carry = { url: window.location.href, state: { ...window.history.state } };
        pendingBacks++;
        window.history.back();
        clearTimeout(fallback);
        fallback = setTimeout(() => {
          if (pendingBacks === 0) return;
          pendingBacks = 0; // 늦게 온 popstate 는 그냥 지나가요(이미 그 칸에서 벗어난 뒤라 다른 화면이 받아도 같은 자리예요)
          carry = null;
          flush();
        }, BACK_TIMEOUT_MS);
      }
      releaseAfterClose();
    };
  }, [open]);
}
