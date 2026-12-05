import { Countdown } from "@/shared/ui";
import styles from "./MapHeader.module.css";

/** Figma v3.3 C01 · C03 지도 위 헤더: 이름 · 편지 수, 그 아래 16 에 카운트다운 카드(좌우 20). 위쪽 스크림 */
export function MapHeader({ name, letterCount, countdown }: { name: string; letterCount: number; countdown: string | null }) {
  return (
    <header className={styles.header}>
      <h1 className={styles.name}>{name}의 마일맵</h1>
      <p className={styles.count}>편지 {letterCount}통</p>
      {countdown && <Countdown value={countdown} />}
    </header>
  );
}
