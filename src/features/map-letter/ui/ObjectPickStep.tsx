"use client";

import { useEffect, type ReactNode } from "react";
import { CHRISTMAS_OBJECTS, PHOTO_DESIGN, findObject, type EnvelopeChoice } from "@/seasons/christmas/objects";
import { Button, Icon, RemoteImage, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import { preloadSegmenter } from "../lib/segment-subject";
import { STICKER_ACCEPT } from "./StickerStep";
import styles from "./ObjectPickStep.module.css";

/**
 * A03 담을 오브제 고르기 (Figma v3.3 3293:50794). 큰 미리보기 + 아래 다섯 칸(봉투 · 붕어빵 · 트리 · 선물상자 · 사진).
 * 화면만 그려요. 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 * - 「사진」: 스티커가 없거나 이미 고른 상태면 사진 고르기가 바로 열리고(A03-b 로), 만든 스티커가 있으면 눌러서 그 스티커를 골라요
 * - 스티커를 고르면 오브제 값이 PHOTO 예요. 지도 핀은 이 값으로 스티커 · 오브제 중 무엇을 보여 줄지 정해요
 */
export function ObjectPickStep({ selected, onSelect, sticker, onStickerExpired, onPhoto, onBack, onDone, saving, toast }: {
  selected: EnvelopeChoice;
  onSelect: (code: EnvelopeChoice) => void;
  sticker: string | null; // 저장된 내 사진 스티커 주소
  onStickerExpired?: () => void; // 서버 스티커 주소(5분 유효)가 깨졌을 때 새 주소 받기
  onPhoto: (file: File) => void;
  onBack: () => void;
  onDone: () => void;
  saving: boolean;
  toast: ReactNode;
}) {
  useEffect(() => { // 「사진」을 누르기 전에 누끼 엔진 · 모델(약 6MB)을 받아 두되, 오브제 고르기와 다투지 않게 한가할 때 받아요
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => preloadSegmenter(), { timeout: 5000 });
    return () => cancel(id);
  }, []);
  const photo = selected === PHOTO_DESIGN && sticker ? sticker : null;
  const object = findObject(selected) ?? CHRISTMAS_OBJECTS[0];
  return (
    <ScreenLayout
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="지도 위 내 편지가 이렇게 보여요">{"무엇에 담아\n보낼까요?"}</ScreenTitle>}
      cta={
        <>
          {toast}
          <Button onClick={onDone} aria-busy={saving || undefined}>{photo ? "이 스티커에 담기" : `${object.name}에 담기`}</Button>
        </>
      }
    >
      <div className={styles.stage}>
        <div key={photo ? PHOTO_DESIGN : object.code} className={styles.pop}>
          <Art src={photo ?? object.image} className={styles.preview} onExpired={onStickerExpired} />
        </div>
        <div className={styles.floor} aria-hidden />
        <p className={styles.name} aria-live="polite">{photo ? "내 사진 스티커" : object.name}</p>
      </div>
      <ul className={styles.options}>
        {CHRISTMAS_OBJECTS.map((o) => (
          <li key={o.code}>
            <button
              type="button"
              className={styles.option}
              aria-pressed={!photo && o.code === object.code}
              onClick={() => onSelect(o.code)}
            >
              <Art src={o.image} className={styles.tile} />
              {o.name}
            </button>
          </li>
        ))}
        <li>
          {sticker && !photo ? (
            <button type="button" className={styles.option} aria-pressed={false} onClick={() => onSelect(PHOTO_DESIGN)}>
              <Art src={sticker} className={styles.tile} onExpired={onStickerExpired} />
              사진
            </button>
          ) : (
            // label 로 감싸서 누른 그 순간 사진 고르기가 열려요 (인앱 브라우저는 다른 곳에서 열면 막혀요)
            <label className={styles.option} data-selected={photo ? true : undefined}>
              <input
                type="file"
                accept={STICKER_ACCEPT}
                className={styles.file}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onPhoto(file);
                }}
              />
              {photo ? <Art src={photo} className={styles.tile} onExpired={onStickerExpired} /> : <span className={styles.tile}><Icon name="plus" size={20} /></span>}
              사진
            </label>
          )}
        </li>
      </ul>
    </ScreenLayout>
  );
}

/** 오브제 · 스티커 그림 (Figma Slot) */
function Art({ src, className, onExpired }: { src: string; className: string; onExpired?: () => void }) {
  return (
    <span className={className}>
      <RemoteImage src={src} alt="" draggable={false} onExpired={onExpired} />
    </span>
  );
}
