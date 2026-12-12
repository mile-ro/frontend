"use client";

import type { ReactNode } from "react";
import { Fireworks } from "@/seasons/ui/Fireworks";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { BottomSheet, Button, Dialog, ScreenLayout, SheetHead, TopBar } from "@/shared/ui";
import styles from "./SentStep.module.css";

/**
 * B7 전송 완료 (#106). B1 첫 화면처럼 친구 마일섬 지도 + 아래 고정 시트(딤 없음).
 * 지도는 섬에 막 뜬 내 오브제로 다가가고(app 이 MapCanvas focusIndex 로), 위에서 폭죽이 터져요(모션 줄이기면 없음).
 * 화면만 그려요. 지도 · 팝업 · 토스트를 언제 띄울지는 app 에서 정해요.
 */
export function SentStep({ mapName, map, onClose, onMakeMine, onOneOnOne, children }: {
  mapName: string;
  map: ReactNode; // 친구 마일섬 지도 (entities/christmas-map MapCanvas)
  onClose: () => void; // 오른쪽 위 「닫기」
  onMakeMine: () => void; // 「나도 받아 보기」
  onOneOnOne: () => void; // 「1:1 거리편지 보내기」 → B7-o
  children?: ReactNode; // 팝업 · 토스트
}) {
  return (
    <ScreenLayout
      theme="map"
      background={<>{map}<Snowfall /><Fireworks /></>}
      top={<TopBar right={<button type="button" className={styles.close} onClick={onClose}>닫기</button>} />}
    >
      <BottomSheet open dim={false} onClose={() => {}} label="편지 전송 완료" className={styles.sheet}>
        <SheetHead title={`${mapName}의 마일섬에\n내 요정이 떴어요`} description="12월 25일 0시에 열려요!" />
        <div className={styles.actions}>
          <Button onClick={onMakeMine}>나도 받아 보기</Button>
          <Button variant="text" onClick={onOneOnOne}>1:1 거리편지 보내기</Button>
        </div>
      </BottomSheet>
      {/* 시트는 transform 이 있어서 안에 두면 fixed 위치가 시트 기준이 돼요. 밖에 두고 시트 위로 올려요 */}
      <div className={styles.overlays}>{children}</div>
    </ScreenLayout>
  );
}

/** B7-o 다른 사람에게 보내기 안내 (Figma 3452:19458). 1:1 거리편지는 MVP 이후라 안내만 하고 「알겠어요」로 닫아요 */
export function OneOnOneDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="크리스마스 시즌 이후에 열려요"
      description={"12월 26일부터 한 사람에게 거리만큼\n건너가는 편지를 보낼 수 있어요"}
    >
      <Button variant="neutral" className={styles.ok} onClick={onClose}>알겠어요</Button>
    </Dialog>
  );
}
