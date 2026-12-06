"use client";

import { Button, Dialog } from "@/shared/ui";
import styles from "./SeasonEndDialog.module.css";

/**
 * C08 시즌 종료 팝업 (Figma v3.3 3293:51437). 1/1 0시(CLOSED) 이후 내 마일맵에 처음 들어올 때 한 번만, 닫으면 지도는 계속 봐요.
 * - 새해 오브제 그림이 아직 없어서 Figma 처럼 빈 자리(점선)로 둬요
 * - 「새해 편지 쓰기」(1:1 거리 편지)는 MVP 이후라 버튼을 빼고, 남은 「닫기」를 그 자리(neutral 54)에 둬요
 */
export function SeasonEndDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={"올해 크리스마스는\n여기까지"} description="새해엔 1:1 거리편지로 만나요">
      <div className={styles.object} aria-hidden><span>새해 오브제</span></div>
      <Button variant="neutral" className={styles.close} onClick={onClose}>닫기</Button>
    </Dialog>
  );
}
