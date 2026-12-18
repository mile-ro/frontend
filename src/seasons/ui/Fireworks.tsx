import type { CSSProperties } from "react";
import styles from "./Fireworks.module.css";

/** 서버 · 클라이언트가 같은 불꽃 배치를 그리도록 고정 시드 (Snowfall 과 같은 방식) */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const COLORS = ["var(--gold)", "var(--lamp)", "var(--dark-red)", "var(--on-dark)", "var(--glow-green)"];
const SPARKS = 20; // 한 번 터질 때 불꽃 수

/** 화면 위쪽에서 차례로 터지는 불꽃 6번 (약 2.6초). 위치 % · 시작 ms · 퍼지는 반지름 px */
const BURSTS = (() => {
  const r = seeded(25);
  return [
    { x: 28, y: 18, delay: 0, radius: 108 },
    { x: 72, y: 13, delay: 380, radius: 124 },
    { x: 50, y: 30, delay: 820, radius: 100 },
    { x: 18, y: 36, delay: 1250, radius: 92 },
    { x: 82, y: 33, delay: 1600, radius: 104 },
    { x: 56, y: 15, delay: 2050, radius: 116 },
  ].map((b, i) => ({
    ...b,
    sparks: Array.from({ length: SPARKS }, (_, k) => {
      const angle = (k / SPARKS) * Math.PI * 2 + r() * 0.3;
      const dist = b.radius * (0.7 + r() * 0.3);
      return {
        "--x": `${(Math.cos(angle) * dist).toFixed(1)}px`,
        "--y": `${(Math.sin(angle) * dist).toFixed(1)}px`,
        "--c": COLORS[(i + k) % COLORS.length],
        "--delay": `${b.delay}ms`,
      } as CSSProperties;
    }),
  }));
})();

/**
 * 축하 폭죽 (Figma 노트 「폭죽 효과 넣기」). 들어올 때 한 번만 터지고 끝나요. loop 면 쉬었다 다시 터지기를 되풀이해요(C05 오픈 배경, #134).
 * 꾸밈이라 스크린 리더에는 읽히지 않고, 터치는 아래로 통과해요. 동작 줄이기 설정이면 보이지 않아요
 */
export function Fireworks({ loop = false }: { loop?: boolean }) {
  return (
    <div className={styles.fireworks} data-loop={loop || undefined} aria-hidden>
      {BURSTS.map((b, i) => (
        <div key={i} className={styles.burst} style={{ left: `${b.x}%`, top: `${b.y}%`, "--delay": `${b.delay}ms` } as CSSProperties}>
          <span className={styles.flash} />
          {b.sparks.map((style, k) => <span key={k} className={styles.spark} style={style} />)}
        </div>
      ))}
    </div>
  );
}
