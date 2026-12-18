import { Countdown, PixelIcon } from "@/shared/ui";
import styles from "./MapHeader.module.css";
import { BGM_TOGGLE_ATTR } from "@/shared/lib/bgm";

/**
 * C01 · C03 섬 위 헤더 (#124): 이름 · 상아색 봉투 + 편지 수, 오른쪽 위 마일스톤 · 플레이어(메뉴), 그 아래 카운트다운.
 * 카운트다운은 카드 없이 글자만, 섬 위쪽에 어두운 그라데이션을 깔아 읽히게 해요
 * - onMenu 가 있으면(주인) 플레이어 아이콘 버튼(A6-m 메뉴), onMilestone 이 있으면 마일스톤 칸을 눌러 장식을 열어요
 * - sound 가 있으면 마일스톤 왼쪽에 BGM 켜기/끄기 버튼
 */
export type HeaderSound = { on: boolean; onToggle: () => void };

export function MapHeader({ name, letterCount, milestone, countdown, sound, onMenu, onMilestone }: {
  name: string; letterCount: number; milestone?: number; countdown: string | null; sound?: HeaderSound; onMenu?: () => void; onMilestone?: () => void;
}) {
  const stone = milestone === undefined ? null : (
    <>
      <PixelIcon name="milestone" size={18} />
      <span className={styles.stoneValue}>{milestone}</span>
    </>
  );
  return (
    <header className={styles.header}>
      <div className={styles.corner}>
        {sound && (
          <button type="button" className={styles.sound} onClick={sound.onToggle} aria-pressed={sound.on} aria-label="배경 음악" data-on={sound.on || undefined} {...{ [BGM_TOGGLE_ATTR]: "" }}>
            <PixelIcon name={sound.on ? "soundOn" : "soundOff"} size={22} />
          </button>
        )}
        {stone && (onMilestone
          ? <button type="button" className={styles.stone} onClick={onMilestone} data-tour="milestone" aria-label={`마일스톤 장식 ${milestone}개 열림 · 장식 보기`}>{stone}</button>
          : <span className={styles.stone} role="img" data-tour="milestone" aria-label={`마일스톤 장식 ${milestone}개 열림`}>{stone}</span>)}
        {onMenu && (
          <button type="button" className={styles.player} onClick={onMenu} aria-label="내 마일섬 메뉴">
            <PixelIcon name="player" size={24} />
          </button>
        )}
      </div>
      <h1 className={styles.name}>{name}의 마일섬</h1>
      <p className={styles.count} data-tour="letters"><PixelIcon name="mail" size={16} />편지 {letterCount}통</p>
      {countdown && <Countdown value={countdown} plain label={onMenu ? "크리스마스 오픈까지" : undefined} />}
    </header>
  );
}
