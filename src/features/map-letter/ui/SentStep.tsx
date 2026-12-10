"use client";

import type { ReactNode } from "react";
import { MapGroundShapes } from "@/entities/christmas-map/ui/MonoMapBackdrop";
import Image from "next/image";
import { Button, Dialog, RemoteImage, ScreenLayout, TopBar } from "@/shared/ui";
import styles from "./SentStep.module.css";

export type SentMark = { name: string; imageUrl: string | null };

/** Figma 지도 조각 안 마커 자리 (스티커 왼쪽 위). 다른 편지 둘, 내 편지는 가운데 아래 */
const OTHER_SPOTS = [[27, 51], [139, 57]] as const;
const MINE_SPOT = [81, 129] as const;

/**
 * B7 전송 완료 (Figma 3293:51036). 화면만 그려요. 팝업 · 토스트를 언제 띄울지는 app 에서 정해요.
 * - 지도 조각: 친구 마일맵에 내 편지가 다른 편지들 사이에 떴다는 걸 보여 주는 그림이에요.
 *   Figma 처럼 동네 지도 그림 위에 다른 편지 스티커(최대 2) + 내 스티커(Mine 골드 이름표)를 둬요
 */
export function SentStep({ mapName, mine, others, onImageExpired, onClose, onMakeMine, onOneOnOne, children }: {
  mapName: string;
  mine: SentMark;
  others: SentMark[];
  onImageExpired?: () => void; // 스티커 주소(5분 유효)가 깨졌을 때 새 주소 받기
  onClose: () => void; // 오른쪽 위 「닫기」
  onMakeMine: () => void; // 「나도 받아 보기」
  onOneOnOne: () => void; // 「1:1 거리편지 보내기」 → C04-b
  children?: ReactNode; // 팝업 · 토스트
}) {
  return (
    <ScreenLayout
      backdrop="paper-dots"
      top={<TopBar right={<button type="button" onClick={onClose}>닫기</button>} />}
      cta={
        <>
          <Button onClick={onMakeMine}>나도 받아 보기</Button>
          <Button variant="text" onClick={onOneOnOne}>1:1 거리편지 보내기</Button>
        </>
      }
    >
      <div className={styles.crop} aria-hidden>
        <svg className={styles.ground} viewBox="71 261 240 240">
          <MapGroundShapes ground={styles.groundFill} blocks={styles.blocks} roads={styles.roads} />
        </svg>
        {others.slice(0, OTHER_SPOTS.length).map((m, i) => (
          <Marker key={i} mark={m} spot={OTHER_SPOTS[i]} onExpired={onImageExpired} />
        ))}
        <Marker mark={{ ...mine, name: `${mine.name} · 나` }} spot={MINE_SPOT} mine onExpired={onImageExpired} />
      </div>
      <div className={styles.head}>
        <h1 className={styles.title}>{`${mapName}의 마일맵에\n내 편지가 떴어요`}</h1>
        <p className={styles.sub}>12월 25일 0시에 열려요!</p>
      </div>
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
      art={<Image src="/seasons/christmas/milo.png" alt="" width={93} height={81} />}
      title="크리스마스 시즌 이후에 열려요"
      description={"12월 26일부터 한 사람에게 거리만큼\n건너가는 편지를 보낼 수 있어요"}
    >
      <Button variant="neutral" className={styles.ok} onClick={onClose}>알겠어요</Button>
    </Dialog>
  );
}

function Marker({ mark, spot, mine, onExpired }: { mark: SentMark; spot: readonly [number, number]; mine?: boolean; onExpired?: () => void }) {
  return (
    <div className={styles.marker} style={{ left: spot[0], top: spot[1] }} data-mine={mine || undefined}>
      <span className={styles.sticker}>
        {mark.imageUrl && <RemoteImage src={mark.imageUrl} alt="" draggable={false} onExpired={onExpired} />}
      </span>
      <span className={styles.tag}>{mark.name}</span>
    </div>
  );
}
