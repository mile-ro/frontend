import type { ReactNode } from "react";
import styles from "./Screen.module.css";
import { Icon } from "./Icon";

export type ScreenTheme = "light" | "map" | "sky";

/**
 * Figma 화면 5슬롯: background(지도 · 눈) · top · title · children(본문) · cta.
 * theme: light = 일반 화면 · map = 밤 지도 · sky = A01 · C05 밤하늘 (seasons/christmas/theme.css)
 */
export function ScreenLayout({ theme = "light", background, top, title, children, cta }: {
  theme?: ScreenTheme; background?: ReactNode; top?: ReactNode; title?: ReactNode; children?: ReactNode; cta?: ReactNode;
}) {
  return (
    <main className={styles.screen} data-theme={theme}>
      {background && <div className={styles.background}>{background}</div>}
      <div className={styles.layer}>
        {top}
        {title}
        {children && <div className={styles.body}>{children}</div>}
        {cta && <div className={styles.cta}>{cta}</div>}
      </div>
    </main>
  );
}

/** 뒤로는 화살표만. 제목과 오른쪽 글자 버튼은 있을 때만 */
export function TopBar({ onBack, title, right }: { onBack?: () => void; title?: ReactNode; right?: ReactNode }) {
  return (
    <header className={styles.top}>
      {onBack && <button type="button" onClick={onBack} aria-label="뒤로"><Icon name="back" /></button>}
      {title && <span className={styles.topTitle}>{title}</span>}
      {right && <span className={styles.topRight}>{right}</span>}
    </header>
  );
}

/** 화면 제목 (Display 26 · hero 면 34). 줄바꿈(\n) 그대로 */
export function ScreenTitle({ children, sub, center, hero }: { children: ReactNode; sub?: ReactNode; center?: boolean; hero?: boolean }) {
  return (
    <div className={styles.title} data-center={center || undefined}>
      <h1 className={styles.heading} data-hero={hero || undefined}>{children}</h1>
      {sub && <p className={styles.sub}>{sub}</p>}
    </div>
  );
}

/**
 * 오픈 카운트다운 (골드 숫자). 기본은 밤 유리 카드, plain 이면 카드 없이 글자만 (지도 헤더).
 * 남은 시간 계산은 serverNow() 쓰는 쪽에서
 */
export function Countdown({ label = "오픈까지", value, plain }: { label?: string; value: string; plain?: boolean }) {
  return (
    <div className={styles.countdown} data-plain={plain || undefined} role="timer" aria-label={`${label} ${value}`}>
      <span className={styles.countdownLabel}>{label}</span>
      <span className={styles.countdownValue}>{value}</span>
    </div>
  );
}
