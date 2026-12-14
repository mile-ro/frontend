"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import styles from "./StickerStep.module.css";

export type StickerState =
  | { kind: "tap"; photoUrl: string; ready: boolean } // 주인공을 한 번 눌러 고르기. ready = 사진을 다 읽었는지
  | { kind: "making"; photoUrl: string } // S02 배경 지우는 중
  | { kind: "done"; options: string[]; picked: number; canRetap: boolean } // S03 성공 (A03-b). 누른 곳을 감싸는 크기별 후보 중 하나
  | { kind: "failed" }; // S03-f 주인공을 못 찾음

export const STICKER_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";

/**
 * B3 사진 커스텀: 내 사진 → 누끼 스티커 (Figma 3293:50845 · S02 · S03-f). 이 스티커가 마지막 편지지(커스텀 사진)에 올라가요. 화면만 그려요. 만들기 · 올리기는 app/c/[mapId]/write 에서 해요.
 * - S03 의 버튼은 MVP 에 꾸미기가 없어서 「꾸미러 가기」 대신 A03-b 의 「이 스티커에 담기」예요
 * - 사진에 물건이 여럿이면 무엇을 딸지 모델이 알 수 없어서, 주인공을 한 번 누르게 해요(애플 「피사체 들어 올리기」와 같은 방식).
 *   누른 곳을 감싸는 후보(부분 · 물체 · 더 넓게)를 보여 주고 고르게 해요
 */
export function StickerStep({ state, onBack, onRepick, onTap, onPick, onRetap, onSave, onUseDefault, saving, toast }: {
  state: StickerState;
  onTap: (x: number, y: number) => void; // 누른 곳. 사진 기준 0~1
  onPick: (index: number) => void; // 후보 바꾸기
  onRetap: () => void; // 「다른 곳 누르기」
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

  if (state.kind === "tap") return <Tap photoUrl={state.photoUrl} ready={state.ready} onUseDefault={onUseDefault} onTap={onTap} onBack={onBack} toast={toast} />;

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
      <img className={styles.sticker} src={state.options[state.picked]} alt="내 사진 스티커" draggable={false} />
      {state.options.length > 1 && (
        <ul className={styles.options} aria-label="스티커 범위 고르기">
          {state.options.map((url, i) => (
            <li key={url}>
              <button type="button" className={styles.option} aria-pressed={i === state.picked} onClick={() => onPick(i)} disabled={saving}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`후보 ${i + 1}`} draggable={false} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {state.canRetap && <Button variant="text" onClick={onRetap} disabled={saving}>다른 곳 누르기</Button>}
    </ScreenLayout>
  );
}

/** 사진을 보여 주고 주인공을 한 번 누르게 해요. 사진을 읽는 동안(3초 안팎)에도 누를 수 있고, 다 읽으면 바로 따요 */
function Tap({ photoUrl, ready, onTap, onBack, onUseDefault, toast }: { onUseDefault: () => void; photoUrl: string; ready: boolean; onTap: (x: number, y: number) => void; onBack: () => void; toast: ReactNode }) {
  const slow = useSlow(!ready);
  return (
    <ScreenLayout
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub={ready ? "원하는 물건의 가운데를 눌러 주세요" : "사진을 살펴보는 중이에요. 먼저 눌러도 돼요"}>편지로 보일 사진을 선택하세요</ScreenTitle>}
      cta={
        <>
          {toast}
          {slow && <Button variant="secondary" onClick={onUseDefault}>기본 스티커로 할게요</Button>}
          <Button variant="text" onClick={onBack}>취소</Button>
        </>
      }
    >
      <button
        type="button"
        className={styles.tapBox}
        aria-label="사진에서 스티커로 만들 곳 누르기"
        onClick={(e) => {
          if (e.detail === 0) return onTap(0.5, 0.5); // 키보드와 보조 기술은 사진 중앙을 선택해요
          const r = e.currentTarget.querySelector("img")?.getBoundingClientRect();
          if (!r || !r.width || !r.height) return;
          const x = (e.clientX - r.left) / r.width;
          const y = (e.clientY - r.top) / r.height;
          if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onTap(x, y);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photoUrl} alt="" draggable={false} />
      </button>
    </ScreenLayout>
  );
}

const SLOW_MS = 8000; // 보통 2~3초. 이보다 걸리면 기다리지 말고 기본 스티커로 갈 수 있게 해요

function useSlow(waiting: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  return waiting && slow;
}

function Making({ photoUrl, onBack, onUseDefault, toast }: { photoUrl: string; onBack: () => void; onUseDefault: () => void; toast: ReactNode }) {
  const slow = useSlow(true);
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
