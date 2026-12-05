import { Countdown } from "@/shared/ui";
import styles from "./MapHeader.module.css";

/**
 * C01 · C03 지도 위 헤더: 이름 · 편지 수, 그 아래 카운트다운.
 * 카운트다운은 카드 없이 글자만, 지도 위쪽 전체에 어두운 그라데이션을 깔아 읽히게 해요
 */
export function MapHeader({ name, letterCount, countdown }: { name: string; letterCount: number; countdown: string | null }) {
  return (
    <header className={styles.header}>
      <h1 className={styles.name}>{name}의 마일맵</h1>
      <p className={styles.count}>편지 {letterCount}통</p>
      {countdown && <Countdown value={countdown} plain />}
    </header>
  );
}
