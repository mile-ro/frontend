import type { ReactNode } from "react";
import styles from "./Screen.module.css";
import { Icon } from "./Icon";

export type ScreenTheme = "light" | "map" | "sky" | "stage";

/**
 * 화면 뒤에 까는 배경 사진 이름. 사진 · 크기 · 반복 · 위쪽 흐림은 시즌 테마 CSS 가 정해요.
 * 새 배경 등록: ① public/seasons/<시즌>/backdrops/ 에 파일 ② seasons/<시즌>/theme.css 에 [data-backdrop="이름"] 토큰 ③ 여기 이름 추가
 */
export type ScreenBackdrop = "paper-dots";

/**
 * Figma 화면 5슬롯: background(지도 · 눈) · top · title · children(본문) · cta.
 * theme: light = 일반 화면 · map = 밤 지도 · sky = A01 · C05 밤하늘 · stage = 뒤에 깔린 3D 무대가 보이는 투명 화면 (seasons/christmas/theme.css)
 * backdrop: 배경 사진 (theme 바탕 위, background 슬롯 아래)
 * fit: 화면을 한 화면 높이에 맞춰 페이지는 스크롤되지 않게 해요. 본문이 남은 높이만 쓰고, 긴 목록은 본문 안에서 스크롤해요(CTA 는 늘 아래)
 */
export function ScreenLayout({ theme = "light", backdrop, background, top, title, children, cta, fit }: {
  theme?: ScreenTheme; backdrop?: ScreenBackdrop; background?: ReactNode; top?: ReactNode; title?: ReactNode; children?: ReactNode; cta?: ReactNode; fit?: boolean;
}) {
  return (
    <main className={styles.screen} data-theme={theme} data-fit={fit || undefined}>
      {backdrop && <div className={styles.backdrop} data-backdrop={backdrop} aria-hidden />}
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
  // value 는 「DD:HH:MM:SS」. 화면엔 「02 : 14 : 03 : 22」처럼 띄워 쓰고, 스크린 리더엔 「2일 14시간 3분 22초」로 읽혀요
  const parts = value.split(":");
  const spoken = parts.length === 4 ? parts.map((n, i) => `${Number(n)}${["일", "시간", "분", "초"][i]}`).join(" ") : value;
  if (plain && parts.length === 4) {
    // 섬 헤더(#124): 카드 · 전광판 점 없이 섬 글꼴 숫자 네 칸 + 아래 작은 단위. 칸 사이는 금빛 점 두 개
    return (
      <div className={styles.countdown} data-plain role="timer" aria-label={`${label} ${spoken}`}>
        <span className={styles.countdownLabel}>{label}</span>
        <span className={styles.units} aria-hidden>
          {parts.map((n, i) => (
            <span key={i} className={styles.unit}>
              <b>{n}</b><small>{["일", "시간", "분", "초"][i]}</small>
            </span>
          ))}
        </span>
      </div>
    );
  }
  return (
    <div className={styles.countdown} data-plain={plain || undefined} role="timer" aria-label={`${label} ${spoken}`}>
      <span className={styles.countdownLabel}>{label}</span>
      <span className={styles.countdownValue} aria-hidden><span className={styles.countdownDots}>{parts.join(" : ")}</span></span>
    </div>
  );
}
