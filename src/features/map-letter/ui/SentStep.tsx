"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Fireworks } from "@/seasons/ui/Fireworks";
import { Button, Dialog, ScreenLayout, TopBar } from "@/shared/ui";
import styles from "./SentStep.module.css";

const BROWSE_AFTER_MS = 3200; // 이만큼 축하한 뒤 글이 아래로 내려가 친구 섬을 둘러볼 수 있어요

/**
 * B7 전송 완료 (#106 · #124). 친구 마일섬(3D 눈섬)에서 막 뜬 내 요정에게 다가가 있고(app 이 MapScene focusPin · mineIndex 로),
 * 위에서 폭죽이 터져요(모션 줄이기면 없음).
 * 잠깐 뒤 「내 요정이 떴어요」 글이 아래로 내려가 작아지고, 섬을 끌어 친구 섬을 둘러볼 수 있어요. 페이지는 세로로 스크롤되지 않아요.
 * 화면만 그려요. 지도 · 팝업 · 토스트를 언제 띄울지는 app 에서 정해요.
 */
export function SentStep({ mapName, map, onClose, onMakeMine, onOneOnOne, children }: {
  mapName: string;
  map: ReactNode; // 친구 마일섬 (features/christmas-map MapScene)
  onClose: () => void; // 오른쪽 위 「닫기」
  onMakeMine: () => void; // 「나도 받아 보기」
  onOneOnOne: () => void; // 「1:1 거리편지 보내기」 → B7-o
  children?: ReactNode; // 팝업 · 토스트
}) {
  const [browsing, setBrowsing] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setBrowsing(true), BROWSE_AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <ScreenLayout
      theme="map"
      fit
      background={<><div className={styles.map} data-low={browsing || undefined}>{map}</div><Fireworks /></>}
      top={<TopBar right={<button type="button" className={styles.close} onClick={onClose}>닫기</button>} />}
    >
      <section className={styles.panel} data-browsing={browsing || undefined} aria-label="편지 전송 완료">
        <button type="button" className={styles.head} onClick={() => setBrowsing((b) => !b)} aria-expanded={!browsing}>
          <span className={styles.title}>{browsing ? `${mapName}의 마일섬에 내 요정이 떴어요` : `${mapName}의 마일섬에\n내 요정이 떴어요`}</span>
          {!browsing && <span className={styles.desc}>12월 25일 0시에 열려요! 섬을 끌어 둘러봐요</span>}
        </button>
        <div className={styles.actions}>
          <Button onClick={onMakeMine}>나도 받아 보기</Button>
          {!browsing && <Button variant="text" onClick={onOneOnOne}>1:1 거리편지 보내기</Button>}
        </div>
      </section>
      <div className={styles.overlays} data-low={browsing || undefined}>{children}</div>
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
