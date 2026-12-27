"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { MiloOutfit } from "@/seasons/christmas/milo-3d";
import type { MiloLook, PinMood, MiloStage as Stage, StageShot } from "../lib/milo-stage";
import styles from "./MiloStage.module.css";
import { MiloFace } from "@/seasons/ui/MiloFace";
import { Snowfall } from "@/seasons/ui/Snowfall";

export type { PinMood, StageShot };

/** 단계 화면이 무대에 시키는 연출. 3D 가 없으면(받는 중 · WebGL 없음) 아무 일도 안 하고, send 는 바로 끝나요 */
export type StageControls = {
  ready: boolean; // 3D 가 그려졌는지. 아니면 2D 그림 · CSS 봉투로 대신해요
  hop: (small?: boolean) => void;
  setPin: (m: PinMood | null) => void;
  dropPin: () => void;
  charge: (p: number) => void;
  send: () => Promise<void>;
  resetEnvelope: () => void;
};
const StageContext = createContext<StageControls>({
  ready: false, hop: () => {}, setPin: () => {}, dropPin: () => {}, charge: () => {}, send: async () => {}, resetEnvelope: () => {},
});
export const useMiloStage = () => useContext(StageContext);
const FACE_AFTER_MS = 2500; // 3D 가 이보다 늦으면 빈 무대 대신 2D 얼굴을 보여 줘요
const LOCKED: StageShot[] = ["pick", "name", "face", "place", "seal"];

/**
 * 편지 쓰기 3D 무대 (#102 → #106). 오브제 담기 → 닉네임 → 위치 → 편지 쓰기 → 전달 내내 이 무대 하나를 유지하고,
 * 단계(shot)가 바뀌면 카메라 · 연출만 바꿔요. 단계 화면(children)은 그 위에 투명하게(ScreenLayout theme="stage") 올라가요.
 * - 이름표 · 핀 이름표처럼 마일로를 따라가야 하는 건 CSS 변수 --anchor-x/y 로 자리를 받아요(position: fixed)
 * - WebGL 을 못 쓰거나 3D 가 늦으면(FACE_AFTER_MS) 2D 마일로 얼굴을 단계에 맞는 자리에 보여 줘요. 금방 뜰 때는 눈 내리는 밤하늘에서 바로 무대가 나타나요
 * - 사진 얼굴(#110): face 캔버스를 3D 머리 앞면에 입히고 피부를 skin 색으로 맞춰요. 3D 가 뜨기 전 · WebGL 이 없으면 픽셀 마일로만 보여요(#124: 2D 렌더 그림은 걷어냈어요).
 *   캔버스 내용이 바뀌면 faceVersion 을 올려 주세요
 */
export function MiloStage({ outfit, look, face = null, faceVersion = 0, shot, children }: {
  outfit: MiloOutfit;
  look?: MiloLook; // 요정 옷 색 · 프리소마 팀(볼터치 · 왕관). 처음 그릴 때만 읽어요(바꾸려면 key 로 새로 그려요)
  face?: { canvas: HTMLCanvasElement; skin: number } | null; faceVersion?: number; shot: StageShot; children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef({ outfit, shot, face, look });
  const [ready, setReady] = useState(false);
  const [needFace, setNeedFace] = useState(false);

  useEffect(() => {
    let alive = true;
    const slow = setTimeout(() => setNeedFace(true), FACE_AFTER_MS);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void import("../lib/milo-stage").then(({ createMiloStage }) => {
      if (!alive || !canvas.current || !root.current) return;
      const s = createMiloStage(canvas.current, { reducedMotion, shot: latest.current.shot, anchorEl: root.current, onReady: () => setReady(true) });
      s?.setOutfit(latest.current.outfit, latest.current.look);
      if (latest.current.face) s?.setFace(latest.current.face);
      stage.current = s;
      if (!s) setNeedFace(true); // WebGL 을 못 써요
    }).catch(() => { if (alive) setNeedFace(true); });
    return () => {
      alive = false;
      clearTimeout(slow);
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    if (latest.current.outfit === outfit) return;
    latest.current.outfit = outfit;
    stage.current?.setOutfit(outfit, latest.current.look);
  }, [outfit]);
  useEffect(() => {
    latest.current.face = face;
    stage.current?.setFace(face);
  }, [face, faceVersion]);
  useEffect(() => {
    latest.current.shot = shot;
    stage.current?.setShot(shot);
  }, [shot]);

  // 한 화면짜리 단계(고르기 · 닉네임 · 얼굴 · 위치 · 전달)는 페이지 스크롤 · 튕김을 막아요. 인스타 · 카톡 인앱과 iOS 는 한 화면 높이여도
  // 위아래로 튕기며 움직여서, 3D 와 겹쳐 버벅이고 마일로 끌기와도 부딪혀요. 편지 쓰기만 길어서 그대로 스크롤해요
  const locked = LOCKED.includes(shot);
  useEffect(() => {
    if (!locked) return;
    const html = document.documentElement, body = document.body;
    const before = [html.style.overflow, html.style.overscrollBehavior, body.style.overflow, body.style.overscrollBehavior];
    window.scrollTo(0, 0);
    html.style.overflow = body.style.overflow = "hidden";
    html.style.overscrollBehavior = body.style.overscrollBehavior = "none";
    return () => { [html.style.overflow, html.style.overscrollBehavior, body.style.overflow, body.style.overscrollBehavior] = before; };
  }, [locked]);

  const controls = useMemo<StageControls>(() => ({
    ready,
    hop: (small) => stage.current?.hop(small),
    setPin: (m) => stage.current?.setPin(m),
    dropPin: () => stage.current?.dropPin(),
    charge: (p) => stage.current?.charge(p),
    send: () => (ready && stage.current ? stage.current.send() : Promise.resolve()),
    resetEnvelope: () => stage.current?.resetEnvelope(),
  }), [ready]);

  return (
    <div ref={root} className={styles.root} data-shot={shot} data-ready={ready || undefined} data-locked={locked || undefined}>
      <div className={styles.stage}>
        <canvas ref={canvas} className={styles.canvas} aria-hidden />
        {!ready && <div className={styles.snow}><Snowfall /></div>}
        {!ready && needFace && (
          <span className={styles.fallback} aria-hidden>
            <MiloFace size={200} />
          </span>
        )}
      </div>
      <StageContext.Provider value={controls}>{children}</StageContext.Provider>
    </div>
  );
}
