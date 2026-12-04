import styles from "./MonoMapBackdrop.module.css";

/**
 * 라이트 화면 뒤에 흐리게 깔리는 동네 지도 그림 (Figma Map Ground · Theme=Mono, 375×812).
 * 꾸밈이라 스크린 리더에서 숨겨요. ScreenLayout 의 background 슬롯에 넣어요.
 */
export function MonoMapBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden>
      <svg className={styles.map} viewBox="0 0 375 812" preserveAspectRatio="xMidYMin slice">
        <rect width="375" height="812" className={styles.ground} />
        <g className={styles.blocks}>
          {BLOCKS.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="6" />)}
        </g>
        <g className={styles.roads} fill="none">
          <path d="M-40 640C60 600 150 668 250 640C320 620 352 560 420 540" strokeWidth="22" strokeLinecap="round" />
          <path d="M262 860C238 770 300 700 270 600C250 520 300 470 284 360" strokeWidth="14" strokeLinecap="round" />
          <path d="M-20 236H400" strokeWidth="10" />
          <path d="M128 120V600" strokeWidth="8" />
          <path d="M-20 456C80 466 180 440 400 380" strokeWidth="8" />
          <path d="M220 120L208 360" strokeWidth="4" />
          <path d="M-20 360H120" strokeWidth="4" />
        </g>
      </svg>
      <div className={styles.fade} />
    </div>
  );
}

const BLOCKS = [
  [-10, 150, 96, 74], [100, 140, 126, 70], [236, 160, 150, 84], [-6, 262, 86, 120], [146, 230, 72, 116],
  [284, 262, 100, 94], [94, 378, 112, 72], [222, 368, 72, 66], [-10, 470, 122, 78], [300, 398, 90, 112],
  [150, 484, 94, 62], [8, 700, 112, 92], [150, 712, 82, 72], [300, 690, 90, 122], [212, 600, 60, 52],
] as const;
