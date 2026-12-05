"use client";

import type { ReactNode } from "react";
import { Button, ScreenLayout, TopBar } from "@/shared/ui";
import styles from "./OpenScreens.module.css";

/**
 * C07 다 읽은 뒤 (Figma v3.3 3293:51403). 화면만 그려요.
 * - 불 켜진 트리 3D 그림이 아직 없어서 빈 자리(점선)로 둬요
 * - 「관리 링크 새로 받기」: 12/25 이후에도 마일맵을 다시 열 수 있게 링크를 다시 저장하는 길 (C03-n → C00)
 */
export function AllReadScreen({ count, onToMap, onRenew, children }: {
  count: number;
  onToMap: () => void; // 「내 마일맵으로」 · 오른쪽 위 「닫기」
  onRenew: () => void;
  children?: ReactNode; // 확인 팝업 · 시트 · 토스트
}) {
  return (
    <ScreenLayout
      top={<TopBar right={<button type="button" onClick={onToMap}>닫기</button>} />}
      cta={
        <>
          <Button onClick={onToMap}>내 마일맵으로</Button>
          <Button variant="text" onClick={onRenew}>관리 링크 새로 받기</Button>
        </>
      }
    >
      <div className={styles.tree} aria-hidden><span>불 켜진 트리 3D</span></div>
      <div className={styles.readHead}>
        <h1 className={styles.readTitle}>{`${count}통,\n다 읽었어요`}</h1>
        <p className={styles.readSub}>편지는 마일맵에 남아요</p>
      </div>
      {children}
    </ScreenLayout>
  );
}
