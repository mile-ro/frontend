"use client";

import { useEffect, useRef } from "react";
import type { IslandPreview as Preview } from "../lib/island-preview";
import styles from "./IslandPreview.module.css";

/**
 * A2 이름 정하기 아래 3D 미리 보기 칸 (#132). 빈 섬이 천천히 돌아요. 남은 높이를 채우고, 손으로 돌릴 수 없어요.
 * WebGL 을 못 쓰면 빈 칸만 남아요
 */
export function IslandPreview() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false;
    let preview: Preview | null = null;
    import("../lib/island-preview").then(({ createIslandPreview }) => {
      if (gone || !canvas.current) return;
      preview = createIslandPreview(canvas.current, { reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    });
    return () => {
      gone = true;
      preview?.dispose();
    };
  }, []);

  return (
    <div className={styles.stage}>
      <canvas ref={canvas} className={styles.canvas} aria-hidden />
    </div>
  );
}
