"use client";

import { Button, Dialog } from "@/shared/ui";
import styles from "./SeasonEndDialog.module.css";
import { MiloFace } from "@/seasons/ui/MiloFace";

/**
 * C08 시즌 종료 팝업 (Figma v3.3 3293:51437). 1/1 0시(CLOSED) 이후 내 마일섬에 처음 들어올 때 한 번만, 닫으면 지도는 계속 봐요.
 * - 맨 위 시무룩한 픽셀 마일로(#124), 버튼은 「새해 편지 쓰기」(Figma C4: 검정 Neutral) + 「닫기」
 * - 「새해 편지 쓰기」(1:1 거리편지)는 MVP 에 없어서, 무엇을 할지는 부르는 쪽(app)이 정해요
 */
export function SeasonEndDialog({ open, onClose, onNewYear }: { open: boolean; onClose: () => void; onNewYear: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      art={<MiloFace size={104} />}
      title={"크리스마스 시즌이\n종료됐어요!"}
      description={"새해 편지는 보내고 싶은 사람에게\n지금 바로 보낼 수 있어요"}
    >
      <div className={styles.buttons}>
        <Button variant="neutral" onClick={onNewYear}>새해 편지 쓰기</Button>
        <Button variant="text" onClick={onClose}>닫기</Button>
      </div>
    </Dialog>
  );
}
