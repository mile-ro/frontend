"use client";

import { type RefObject, useEffect, useRef } from "react";
import type { MiloOutfit } from "@/seasons/christmas/milo-3d";
import type { ArrivalIsland } from "@/seasons/christmas/arrival-island";
import styles from "./OpenScreens.module.css";

/**
 * C05 가운데 3D 섬 칸 (#134). 남은 높이를 채우고 손으로 돌릴 수 없어요(터치는 그대로 지나가요).
 * snapshot 에 지금 모습을 PNG 주소로 돌려주는 함수를 넣어 줘요(스토리 카드). WebGL 을 못 쓰면 빈 칸이에요
 */
export function ArrivalIslandView({ outfits, snapshot, paused = false }: { outfits: MiloOutfit[]; snapshot?: RefObject<(() => string | null) | null>; paused?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const island = useRef<ArrivalIsland | null>(null);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
    island.current?.pause(paused);
  }, [paused]);
  const key = outfits.join(",");
  useEffect(() => {
    let gone = false;
    import("@/seasons/christmas/arrival-island").then(({ createArrivalIsland }) => {
      if (gone || !canvas.current) return;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      island.current = createArrivalIsland(canvas.current, { outfits: key ? (key.split(",") as MiloOutfit[]) : [], reducedMotion });
      if (pausedRef.current) island.current?.pause(true);
      if (snapshot) snapshot.current = island.current?.snapshot ?? null;
    });
    return () => {
      gone = true;
      if (snapshot) snapshot.current = null;
      island.current?.dispose();
      island.current = null;
    };
  }, [key, snapshot]);
  return (
    <div className={styles.island}>
      <canvas ref={canvas} className={styles.islandCanvas} aria-hidden />
    </div>
  );
}
