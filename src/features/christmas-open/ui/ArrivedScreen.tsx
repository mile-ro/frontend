"use client";

import type { ReactNode, RefObject } from "react";
import type { MiloOutfit } from "@/seasons/christmas/milo-3d";
import { Fireworks } from "@/seasons/ui/Fireworks";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, ScreenLayout } from "@/shared/ui";
import { ArrivalIslandView } from "./ArrivalIslandView";
import styles from "./OpenScreens.module.css";

/**
 * C05 12/25 0시 오픈 (#134). 밤하늘 + 눈 + 쉬지 않고 터지는 불꽃. 화면만 그려요.
 * - 위: 「12월 25일 0시」 · 「메리 크리스마스!」
 * - 가운데: 동그란 3D 눈섬(가운데 트리)에 도착한 요정이 모두 서서 화면을 보며 통통 튀어요. 섬은 고정
 * - 아래: 「N명의 요정이 내 섬에 찾아왔어요!」 · 「지금 바로 열어보세요」, 버튼 「편지 열기」 · 「스토리에 자랑하기」
 * - 편지가 0통이면 빈 섬 + 「도착한 편지가 없어요」, 버튼은 「내 마일섬으로」
 */
export function ArrivedScreen({ count, outfits, snapshot, paused, onOpen, onShare, onToMap, children }: {
  count: number;
  outfits: MiloOutfit[]; // 도착한 요정마다 옷 (편지 쓴 사람이 고른 마일로)
  snapshot?: RefObject<(() => string | null) | null>; // 스토리 카드에 넣을 지금 섬 그림
  paused?: boolean; // 공유 화면이 덮고 있으면 3D 를 멈춰요
  onOpen: () => void; // 「편지 열기」 → 섬에서 요정 포커스
  onShare: () => void; // 「스토리에 자랑하기」
  onToMap: () => void; // 0통일 때 「내 마일섬으로」
  children?: ReactNode; // 시트 · 토스트
}) {
  const empty = count === 0;
  return (
    <ScreenLayout
      theme="sky"
      fit
      background={<><Snowfall /><Fireworks loop /></>}
      title={
        <div className={styles.skyHead}>
          <p className={styles.eyebrow}>12월 25일 0시</p>
          <h1 className={styles.hero}>메리 크리스마스!</h1>
        </div>
      }
      cta={
        empty ? (
          <Button onClick={onToMap}>내 마일섬으로</Button>
        ) : (
          <>
            <Button onClick={onOpen} className={styles.openButton}>편지 열기</Button>
            <Button variant="text" onClick={onShare}>스토리에 자랑하기</Button>
          </>
        )
      }
    >
      <ArrivalIslandView outfits={empty ? [] : outfits} snapshot={snapshot} paused={paused} />
      {empty ? (
        <div className={styles.count}>
          <p className={styles.countTitle}>도착한 편지가 없어요</p>
          <p className={styles.countSub}>{"올해는 조용한 크리스마스예요\n마일섬은 그대로 남아 있어요"}</p>
        </div>
      ) : (
        <div className={styles.count} aria-live="polite">
          <p className={styles.countTitle}><b>{count}명</b>의 요정이 내 섬에 찾아왔어요!</p>
          <p className={styles.countSub}>지금 바로 열어보세요</p>
        </div>
      )}
      {children}
    </ScreenLayout>
  );
}
