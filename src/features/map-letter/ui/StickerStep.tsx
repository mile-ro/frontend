"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import styles from "./StickerStep.module.css";

export type StickerState =
  | { kind: "making"; photoUrl: string } // S02 배경 지우는 중
  | { kind: "done"; stickerUrl: string } // S03 성공 (A03-b)
  | { kind: "failed" }; // S03-f 주인공을 못 찾음

export const STICKER_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";

/**
 * B3 사진 커스텀: 내 사진 → 누끼 스티커 (Figma 3293:50845 · S02 · S03-f). 이 스티커가 마지막 편지지(커스텀 사진)에 올라가요. 화면만 그려요. 만들기 · 올리기는 app/c/[mapId]/write 에서 해요.
 * - S03 의 버튼은 MVP 에 꾸미기가 없어서 「꾸미러 가기」 대신 A03-b 의 「이 스티커에 담기」예요
 */
export function StickerStep({ state, onBack, onRepick, onSave, onUseDefault, saving, toast }: {
  state: StickerState;
  onBack: () => void; // 뒤로 · 「취소」 → A03
  onRepick: (file: File) => void; // 「다른 사진 고르기」
  onSave: () => void; // 「이 스티커에 담기」
  onUseDefault: () => void; // 「기본 스티커로 할게요」
  saving: boolean;
  toast: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const picker = (
    <input
      ref={input}
      type="file"
      accept={STICKER_ACCEPT}
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // 같은 사진을 다시 골라도 바뀐 걸로 알게
        if (file) onRepick(file);
      }}
    />
  );
  const repick = () => input.current?.click();

  if (state.kind === "making") return <Making photoUrl={state.photoUrl} onBack={onBack} onUseDefault={onUseDefault} toast={toast} />;

  if (state.kind === "failed") {
    return (
      <ScreenLayout
      backdrop="paper-dots"
        top={<TopBar onBack={onBack} />}
        title={<ScreenTitle center sub={"배경과 물건이 잘 구분되는 사진으로\n다시 골라 주세요"}>물건을 찾지 못했어요</ScreenTitle>}
        cta={
          <>
            {toast}
            {picker}
            <Button onClick={repick}>다른 사진 고르기</Button>
            <Button variant="text" onClick={onUseDefault}>기본 스티커로 할게요</Button>
          </>
        }
      >
        <div className={styles.examples}>
          <figure className={styles.example} data-tone="good">
            <span className={styles.exampleArt} aria-hidden><i /></span>
            <figcaption><b>잘 돼요</b>하나만 크게, 단순한 배경</figcaption>
          </figure>
          <figure className={styles.example} data-tone="hard">
            <span className={styles.exampleArt} aria-hidden><i /><i /><i /><i /><i /></span>
            <figcaption><b>어려워요</b>여러 개가 겹치거나 배경이 복잡한 사진</figcaption>
          </figure>
        </div>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      backdrop="paper-dots"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="흰 테두리를 둘러 붙였어요">스티커 완성</ScreenTitle>}
      cta={
        <>
          {toast}
          {picker}
          <p className={styles.note}>원본 사진은 저장 안 해요</p>
          <Button onClick={onSave} aria-busy={saving || undefined}>이 스티커에 담기</Button>
          <Button variant="text" onClick={repick} disabled={saving}>다른 사진</Button>
        </>
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.sticker} src={state.stickerUrl} alt="내 사진 스티커" draggable={false} />
    </ScreenLayout>
  );
}

const SLOW_MS = 8000; // 보통 2~3초. 이보다 걸리면 기다리지 말고 기본 스티커로 갈 수 있게 해요

function Making({ photoUrl, onBack, onUseDefault, toast }: { photoUrl: string; onBack: () => void; onUseDefault: () => void; toast: ReactNode }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <ScreenLayout
      backdrop="paper-dots"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub={slow ? "오래 걸리면 기본 스티커로 해도 괜찮아요" : "보통 2~3초면 끝나요"}>배경을 지우고 있어요</ScreenTitle>}
      cta={
        <>
          {toast}
          {slow && <Button variant="secondary" onClick={onUseDefault}>기본 스티커로 할게요</Button>}
          <Button variant="text" onClick={onBack}>취소</Button>
        </>
      }
    >
      <div className={styles.scanBox} role="status" aria-label="배경을 지우는 중">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photoUrl} alt="" draggable={false} />
        <span className={styles.scan} aria-hidden />
      </div>
      <div className={styles.dots} aria-hidden><i /><i /><i /></div>
    </ScreenLayout>
  );
}
