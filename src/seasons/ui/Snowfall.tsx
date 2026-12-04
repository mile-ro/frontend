import type { CSSProperties } from "react";
import styles from "./Snowfall.module.css";

/** 서버 · 클라이언트가 같은 눈 배치를 그리도록 고정 시드 */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** 작은 눈 46개 (2~5px, 25~80%) + 앞쪽 흐린 눈 6개 (7~13px, 35%, blur 3) — Figma Snowfall */
const FLAKES = (() => {
  const r = seeded(11);
  return Array.from({ length: 52 }, (_, i) => {
    const front = i >= 46;
    const size = front ? 7 + r() * 6 : 2 + r() * 3;
    const duration = (front ? 7 : 10) + r() * 8;
    return {
      front,
      style: {
        left: `${(r() * 100).toFixed(2)}%`, width: size, height: size,
        opacity: front ? 0.35 : +(0.25 + r() * 0.55).toFixed(2),
        "--d": `${duration.toFixed(1)}s`, "--delay": `${(-r() * duration).toFixed(1)}s`,
        "--y0": `${(r() * 100).toFixed(0)}dvh`, "--drift": `${((r() - 0.5) * 40).toFixed(0)}px`,
      } as CSSProperties,
    };
  });
})();

/** 밤 지도 · A01 · C05에만. ScreenLayout background 위, 시트 아래에 둬요. reduced-motion이면 멈춰요 */
export function Snowfall() {
  return (
    <div className={styles.snow} aria-hidden>
      {FLAKES.map((f, i) => <span key={i} className={`${styles.flake} ${f.front ? styles.front : ""}`} style={f.style} />)}
    </div>
  );
}
