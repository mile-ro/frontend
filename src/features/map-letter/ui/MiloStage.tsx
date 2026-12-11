"use client";

import { useEffect, useRef, useState } from "react";
import type { MiloOutfit } from "@/seasons/christmas/milo-3d";
import { RemoteImage } from "@/shared/ui";
import type { MiloStage as Stage } from "../lib/milo-stage";
import styles from "./MiloStage.module.css";

/**
 * B2 화면 전체 3D 무대 (#102, ScreenLayout background 자리). three 를 받는 동안 · WebGL 을 못 쓰면 같은 옷의 2D 그림을 보여 줘요.
 * 첫 장면이 그려지면 2D 그림에서 3D 로 바뀌어요
 */
export function MiloStage({ outfit, image }: { outfit: MiloOutfit; image: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef(outfit);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void import("../lib/milo-stage").then(({ createMiloStage }) => {
      if (!alive || !canvas.current) return;
      const s = createMiloStage(canvas.current, { reducedMotion, onReady: () => setReady(true) });
      s?.setOutfit(latest.current);
      stage.current = s;
    }).catch(() => {}); // 못 받으면 2D 그림 그대로
    return () => {
      alive = false;
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    latest.current = outfit;
    stage.current?.setOutfit(outfit);
  }, [outfit]);

  return (
    <div className={styles.stage} data-ready={ready || undefined}>
      <canvas ref={canvas} className={styles.canvas} aria-hidden />
      {!ready && (
        <span key={outfit} className={styles.fallback}>
          <RemoteImage src={image} alt="" draggable={false} />
        </span>
      )}
    </div>
  );
}
