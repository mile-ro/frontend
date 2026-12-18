"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 화면 배경 음악(BGM). 들어오면 저절로 흘러나오고, 켜기/끄기는 이 기기에 기억해요(localStorage, 민감한 값 아님).
 * - 브라우저(특히 모바일 · 인앱)는 사용자가 한 번 누르기 전에 소리 나는 자동 재생을 막아요.
 *   그래서 먼저 재생을 시도하고, 막히면 화면 어디든 처음 누르는 순간에 시작해요(누른 처리 안에서 바로 play 해야 iOS 가 허락해요)
 * - 앱을 내리거나 다른 탭으로 가면 멈추고, 돌아오면 이어서 틀어요. 화면을 떠나면(언마운트) 멈춰요
 * - 처음에는 소리를 1.5초 동안 천천히 키워요
 * - enabled 가 false 면(섬이 아직 안 보이는 로딩 · 되찾기 화면 등) 틀지 않아요
 */
const KEY = "milero:bgm";
const VOLUME = 0.35;
const UNLOCK = ["pointerdown", "keydown", "touchend"] as const;

function savedOn() {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

function fadeIn(el: HTMLAudioElement) {
  el.volume = 0;
  const start = performance.now();
  const step = (now: number) => {
    el.volume = Math.max(0, Math.min(VOLUME, (VOLUME * (now - start)) / 1500)); // 첫 프레임 시각이 start 보다 앞설 수 있어요
    if (el.volume < VOLUME && !el.paused) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function useBgm(src: string, enabled = true) {
  const [on, setOn] = useState(true);
  const audio = useRef<HTMLAudioElement | null>(null);
  const wantOn = useRef(true);

  useEffect(() => {
    if (!enabled) return;
    const el = new Audio(src);
    el.loop = true;
    el.preload = "auto";
    audio.current = el;
    wantOn.current = savedOn();
    setOn(wantOn.current); // 저장된 설정은 브라우저에서만 읽어요

    const unlock = () => {
      UNLOCK.forEach((t) => document.removeEventListener(t, unlock, true));
      if (wantOn.current && el.paused) el.play().then(() => fadeIn(el)).catch(() => {});
    };
    const tryPlay = () => {
      if (!wantOn.current || document.hidden || !el.paused) return;
      el.play().then(() => fadeIn(el)).catch(() => {
        UNLOCK.forEach((t) => document.addEventListener(t, unlock, { capture: true, passive: true }));
      });
    };
    const onVisible = () => {
      if (document.hidden) el.pause();
      else tryPlay();
    };
    tryPlay();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      UNLOCK.forEach((t) => document.removeEventListener(t, unlock, true));
      el.pause();
      el.removeAttribute("src");
      el.load();
      audio.current = null;
    };
  }, [src, enabled]);

  const toggle = useCallback(() => {
    const el = audio.current;
    const next = !wantOn.current;
    wantOn.current = next;
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? "on" : "off");
    } catch {}
    if (!el) return next;
    if (next) el.play().then(() => fadeIn(el)).catch(() => {});
    else el.pause();
    return next;
  }, []);

  return { on, toggle };
}
