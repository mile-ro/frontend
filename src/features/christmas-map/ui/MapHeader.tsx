import { Countdown, Icon } from "@/shared/ui";
import styles from "./MapHeader.module.css";

/**
 * C01 · C03 지도 위 헤더: 이름 · 편지 수, 그 아래 카운트다운.
 * 카운트다운은 카드 없이 글자만, 지도 위쪽 전체에 어두운 그라데이션을 깔아 읽히게 해요
 * onMenu 가 있으면(A6 주인) 이름 앞 핀과 오른쪽 위 유저 아이콘 버튼(A6-m 메뉴), 카운트다운 이름은 「크리스마스 오픈까지」. 친구가 보는 C01 에는 없어요
 */
export function MapHeader({ name, letterCount, countdown, onMenu }: {
  name: string; letterCount: number; countdown: string | null; onMenu?: () => void;
}) {
  return (
    <header className={styles.header}>
      {onMenu && <button type="button" className={styles.my} onClick={onMenu} aria-label="내 마일섬 메뉴"><Icon name="user" size={20} /></button>}
      <h1 className={styles.name}>{onMenu && <Icon name="pin" size={24} className={styles.pin} />}{name}의 마일섬</h1>
      <p className={styles.count}>편지 {letterCount}통</p>
      {countdown && <Countdown value={countdown} plain label={onMenu ? "크리스마스 오픈까지" : undefined} />}
    </header>
  );
}
