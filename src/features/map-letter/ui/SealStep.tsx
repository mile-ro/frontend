"use client";

import type { ReactNode } from "react";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import styles from "./SealStep.module.css";

/**
 * A08 봉인 확인 (Figma v3.3 3293:50960). 화면만 그려요. 봉인 요청은 app/c/[mapId]/write 에서 해요.
 * - 편지가 봉투에 들어가기 직전 장면. 3D 봉투 그림이 아직 없어서 Figma 처럼 빈 자리(점선, 300×180)로 둬요
 * - 「봉인하기」를 누르면 밀랍이 280ms 동안 찍혀요. 봉인 = 전송이고 12/25 0시 전까지 아무도 못 열어요
 */
export function SealStep({ onBack, onSeal, sealing, toast }: {
  onBack: () => void; // 뒤로 · 「다시 볼게요」 → A07
  onSeal: () => void;
  sealing: boolean;
  toast: ReactNode;
}) {
  return (
    <ScreenLayout
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="봉인하면 고칠 수 없어요">봉인할까요?</ScreenTitle>}
      cta={
        <>
          {toast}
          <div className={styles.actions}>
            <Button variant="secondary" onClick={onBack} disabled={sealing}>다시 볼게요</Button>
            <Button onClick={onSeal} aria-busy={sealing || undefined}>봉인하기</Button>
          </div>
        </>
      }
    >
      <div className={styles.scene} aria-hidden>
        <span className={styles.envelope} />
        {sealing && <span className={styles.wax} />}
      </div>
    </ScreenLayout>
  );
}
