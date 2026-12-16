"use client";

import type { ReactNode } from "react";
import { EnvelopeHero } from "@/seasons/ui/EnvelopeHero";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, ScreenLayout } from "@/shared/ui";
import styles from "./OpenScreens.module.css";

/**
 * C05 12/25 0시 오픈 (Figma v3.3 3293:51258). 밤하늘 + 눈, 떠 있는 봉투 하나와 숫자 하나로 도착을 알려요. 화면만 그려요.
 * - 봉투는 편지 쓰기 · 섬 요정 포커스와 같은 3D 봉투(#124, 선물 더미 그림 대신). 누르면 부들부들
 * - 편지가 0통이면 「도착한 편지가 없어요」 변형 (문구 확정 12/6)
 */
export function ArrivedScreen({ count, farthest, onOpen, onShare, onToMap, children }: {
  count: number;
  farthest: { place: string; km: number } | null; // 「가장 먼 편지는 ○○에서 Nkm 건너왔어요」. 모르면 줄을 빼요
  onOpen: () => void; // 「편지 열기」 → C06
  onShare: () => void; // 「스토리에 자랑하기」
  onToMap: () => void; // 0통일 때 「내 마일섬으로」
  children?: ReactNode; // 시트
}) {
  const empty = count === 0;
  return (
    <ScreenLayout
      theme="sky"
      background={<Snowfall />}
      title={
        <div className={styles.skyHead}>
          <p className={styles.eyebrow}>12월 25일 0시</p>
          <h1 className={styles.hero}>{"메리\n크리스마스"}</h1>
        </div>
      }
      cta={
        empty ? (
          <Button onClick={onToMap}>내 마일섬으로</Button>
        ) : (
          <>
            <Button onClick={onOpen}>편지 열기</Button>
            <Button variant="text" onClick={onShare}>스토리에 자랑하기</Button>
          </>
        )
      }
    >
      <EnvelopeHero label={empty ? "빈 봉투" : `도착한 편지 ${count}통`} />
      {empty ? (
        <div className={styles.count}>
          <p className={styles.countTitle}>도착한 편지가 없어요</p>
          <p className={styles.countSub}>{"올해는 조용한 크리스마스예요\n마일섬은 그대로 남아 있어요"}</p>
        </div>
      ) : (
        <div className={styles.count}>
          <p className={styles.countTitle}><b>{count}</b> 통의 편지가 도착했어요!</p>
          {farthest && <p className={styles.countSub}>가장 먼 편지는 {farthest.place}에서 {farthest.km.toLocaleString()}km 건너왔어요</p>}
        </div>
      )}
      {children}
    </ScreenLayout>
  );
}
