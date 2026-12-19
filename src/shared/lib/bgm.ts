"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 화면 배경 음악(BGM). 들어오면 저절로 흘러나오고, 켜기/끄기는 이 기기에 기억해요(localStorage, 민감한 값 아님).
 * - 브라우저(특히 모바일 · 인앱)는 사용자가 한 번 누르기 전에 소리 나는 자동 재생을 막아요.
 *   그래서 먼저 재생을 시도하고, 막히면 화면을 누를 때마다 다시 시도해 처음 허락되는 순간에 시작해요(누른 처리 안에서 바로 play 해야 iOS 가 허락해요)
 *   막혀서 조용할 때 음악 버튼을 누르면 꺼지지 않고 바로 틀어요
 * - 앱을 내리거나 다른 탭으로 가면 멈추고, 돌아오면 이어서 틀어요. 화면을 떠나면(언마운트) 멈춰요
 * - 처음에는 소리를 1.5초 동안 천천히 키워요
 * - 폰 잠금 화면의 재생 창에는 곡 제목과 그림을 보여 줘요(안 알려 주면 페이지 제목과 사이트 아이콘이 나와요)
 * - enabled 가 false 면(섬이 아직 안 보이는 로딩 · 되찾기 화면 등) 틀지 않아요
 */
const KEY = "milero:bgm";
const VOLUME = 0.35;
const UNLOCK = ["pointerdown", "keydown", "touchend", "click"] as const;
/** 음악 켜기/끄기 버튼에 붙이는 표시. 이 버튼을 누른 건 화면 누르기로 치지 않고 toggle 이 맡아요 */
export const BGM_TOGGLE_ATTR = "data-bgm-toggle";

export type BgmTrack = { src: string; title: string; artist: string; cover: MediaImage };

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

/** track 은 파일 맨 위에 둔 상수로 넘겨요(렌더마다 새로 만들면 음악이 처음부터 다시 나와요) */
export function useBgm(track: BgmTrack, enabled = true) {
  const [on, setOn] = useState(true);
  const audio = useRef<HTMLAudioElement | null>(null);
  const wantOn = useRef(true);
  const stopUnlock = useRef(() => {});

  useEffect(() => {
    if (!enabled) return;
    const { src, title, artist, cover } = track;
    const el = new Audio(src);
    el.loop = true;
    el.preload = "auto";
    audio.current = el;
    // 음악을 멈추고 화면을 떠나도 재생 창은 한동안 남아서, 곡 정보는 지우지 않아요
    if ("mediaSession" in navigator && "MediaMetadata" in window) {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist, artwork: [cover] });
    }
    wantOn.current = savedOn();
    setOn(wantOn.current); // 저장된 설정은 브라우저에서만 읽어요

    // 막힌 뒤 화면을 누를 때마다 다시 시도하고, 실제로 재생된 뒤에야 듣기를 그만둬요.
    // 터치에서는 pointerdown 이 사용자 동작으로 인정되지 않아 막히고, 뒤이은 touchend · click 에서야 열려요
    let listening = false;
    const stop = () => {
      if (!listening) return;
      listening = false;
      UNLOCK.forEach((t) => document.removeEventListener(t, unlock, true));
    };
    stopUnlock.current = stop;
    const listen = () => {
      if (listening) return;
      listening = true;
      UNLOCK.forEach((t) => document.addEventListener(t, unlock, { capture: true, passive: true }));
    };
    function unlock(e: Event) {
      if (!wantOn.current) return stop();
      if (e.target instanceof Element && e.target.closest(`[${BGM_TOGGLE_ATTR}]`)) return; // 음악 버튼은 toggle 이 처리해요
      if (!el.paused) return stop();
      el.play().then(() => { stop(); fadeIn(el); }).catch(() => {});
    }
    const tryPlay = () => {
      if (!wantOn.current || document.hidden || !el.paused) return;
      el.play().then(() => fadeIn(el)).catch(listen);
    };
    const onVisible = () => {
      if (document.hidden) el.pause();
      else tryPlay();
    };
    tryPlay();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stop();
      stopUnlock.current = () => {};
      el.pause();
      el.removeAttribute("src");
      el.load();
      audio.current = null;
    };
  }, [track, enabled]);

  const toggle = useCallback(() => {
    const el = audio.current;
    // 켜짐인데 자동 재생이 막혀 조용한 상태면, 누른 건 "들려 줘" 예요. 꺼지지 않고 지금 틀어요
    const next = !wantOn.current || Boolean(el?.paused && !document.hidden);
    wantOn.current = next;
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? "on" : "off");
    } catch {}
    if (!el) return next;
    if (next) {
      if (el.paused) el.play().then(() => { stopUnlock.current(); fadeIn(el); }).catch(() => {});
    } else el.pause();
    return next;
  }, []);

  return { on, toggle };
}
