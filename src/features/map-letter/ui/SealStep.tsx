"use client";

import type { ReactNode } from "react";
import { envelopeArt } from "@/seasons/christmas/objects";
import { Button, RemoteImage, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import styles from "./SealStep.module.css";

/**
 * B6 봉인 (Figma 3293:50960). 화면만 그려요. 봉인 요청은 app/c/[mapId]/write 에서 해요.
 * - 편지가 봉투에 들어가기 직전 장면. 고른 오브제 그림(사진 스티커면 스티커) 아래 「From. 닉네임」(envelopeArt)
 * - 봉인 = 전송이고 12/25 0시 전까지 아무도 못 열어요
 */
export function SealStep({ design, stickerUrl, nickname, onStickerExpired, onBack, onSeal, sealing, toast }: {
  design?: string | null; // 고른 오브제 값(envelopeDesign). 없으면 기본 봉투
  stickerUrl?: string | null; // 사진 스티커 주소(envelopeImageUrl). design 이 PHOTO 일 때만 써요
  nickname: string;
  onStickerExpired?: () => void; // 서버 스티커 주소(5분 유효)가 깨졌을 때 새 주소 받기
  onBack: () => void; // 뒤로 · 「다시 볼게요」 → B5 편지 쓰기
  onSeal: () => void;
  sealing: boolean;
  toast: ReactNode;
}) {
  return (
    <ScreenLayout
      backdrop="paper-dots"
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
      <div className={styles.scene} data-sealing={sealing || undefined} aria-hidden>
        <span className={styles.envelope}>
          <RemoteImage src={envelopeArt(design, stickerUrl)} alt="" draggable={false} onExpired={onStickerExpired} />
        </span>
        <p className={styles.from}>From. {nickname}</p>
      </div>
    </ScreenLayout>
  );
}
