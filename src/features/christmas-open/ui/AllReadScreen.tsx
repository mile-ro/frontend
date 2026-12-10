"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { Fireworks } from "@/seasons/ui/Fireworks";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, ScreenLayout, TopBar } from "@/shared/ui";
import styles from "./OpenScreens.module.css";

/**
 * C3 다 읽음 (Figma C: 12/25 0시 오픈). 밤하늘 위에 눈이 내리고, 들어올 때 폭죽이 한 번 터져요. 화면만 그려요.
 * - 버튼은 밤 지도처럼 초록(theme="map"), 바탕은 밤하늘 그라데이션이에요 (Figma C3)
 * - 가운데 그림은 초록 봉투 (public/seasons/christmas/envelope-green.webp, 원본 156×128)
 * - 「관리 링크 새로 받기」: 12/25 이후에도 마일맵을 다시 열 수 있게 링크를 다시 저장하는 길
 */
export function AllReadScreen({ onToMap, onRenew, children }: {
  onToMap: () => void; // 「내 마일맵으로」 · 오른쪽 위 「닫기」
  onRenew: () => void;
  children?: ReactNode; // 확인 팝업 · 시트 · 토스트
}) {
  return (
    <ScreenLayout
      theme="map"
      background={
        <>
          <div className={styles.skyBg} />
          <Snowfall />
          <Fireworks />
        </>
      }
      top={<TopBar right={<button type="button" onClick={onToMap}>닫기</button>} />}
      cta={
        <>
          <Button onClick={onToMap}>내 마일맵으로</Button>
          <Button variant="text" onClick={onRenew}>관리 링크 새로 받기</Button>
        </>
      }
    >
      <div className={styles.readArt} aria-hidden>
        <Image src="/seasons/christmas/envelope-green.webp" alt="" width={78} height={64} priority />
      </div>
      <div className={styles.readHead}>
        <h1 className={styles.readTitle}>{"메리 크리스마스!\n도착한 편지를 다 읽었어요"}</h1>
        <p className={styles.readSub}>편지는 마일맵에 남아요</p>
      </div>
      {children}
    </ScreenLayout>
  );
}
