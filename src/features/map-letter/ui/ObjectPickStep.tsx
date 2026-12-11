"use client";

import { useEffect, type ReactNode } from "react";
import { DEFAULT_OBJECT, MILO_OUTFITS, PHOTO_DESIGN, type EnvelopeChoice, type MiloOutfitObject } from "@/seasons/christmas/objects";
import { Button, Chip, Icon, RemoteImage, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import { preloadSegmenter } from "../lib/segment-subject";
import { MiloStage } from "./MiloStage";
import { STICKER_ACCEPT } from "./StickerStep";
import styles from "./ObjectPickStep.module.css";

/**
 * B2 담을 마일로 고르기 (Figma 3293:50794 틀 + #102 3D). 떠 있는 눈섬 위 3D 마일로 + 아래 칸(산타 · 초록 엘프 · 눈사람 · 루돌프 · 붕어빵,
 * 만든 스티커가 있으면 사진). 「랜덤」은 지금과 다른 옷 하나를 골라요.
 * 여기서 고른 옷의 편지지가 편지 쓰기(B5)에 자동으로 나와요. 사진 스티커는 마지막 편지지(커스텀 사진)예요.
 * 화면만 그려요. 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 * - 「내 사진으로 만들기」: 사진 고르기가 바로 열리고 B3 사진 커스텀(스티커 만들기)으로 가요
 * - 만든 스티커가 있으면 「사진」 칸으로 다시 고를 수 있어요. 고르면 오브제 값이 PHOTO 예요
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
  useEffect(() => { // 「내 사진으로 만들기」를 누르기 전에 누끼 엔진 · 모델(약 6MB)을 받아 두되, 오브제 고르기와 다투지 않게 한가할 때 받아요
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => preloadSegmenter(), { timeout: 5000 });
    return () => cancel(id);
  }, []);
  const photo = selected === PHOTO_DESIGN && sticker ? sticker : null;
  const object: MiloOutfitObject = MILO_OUTFITS.find((o) => o.code === selected) ?? MILO_OUTFITS.find((o) => o.code === DEFAULT_OBJECT)!;
  const shuffle = () => {
    const rest = MILO_OUTFITS.filter((o) => o.code !== object.code);
    onSelect(rest[Math.floor(Math.random() * rest.length)].code);
  };
  return (
    <ScreenLayout
      backdrop="paper-dots"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="지도 위 내 편지가 이렇게 보여요">{"무엇에 담아\n보낼까요?"}</ScreenTitle>}
      cta={
        <>
          <div className={styles.toastAt}>{toast}</div>
          {/* label 로 감싸서 누른 그 순간 사진 고르기가 열려요 (인앱 브라우저는 다른 곳에서 열면 막혀요) */}
          <label className={styles.make}>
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
            <Icon name="plus" size={18} />
            내 사진으로 만들기
          </label>
          <Button onClick={onDone} aria-busy={saving || undefined}>{photo ? "이 스티커에 담기" : `${object.name}에 담기`}</Button>
        </>
      }
    >
      <div className={styles.stage}>
        {photo ? (
          <>
            <div className={styles.pop}><Art src={photo} className={styles.preview} onExpired={onStickerExpired} /></div>
            <div className={styles.floor} aria-hidden />
          </>
        ) : <MiloStage outfit={object.outfit} image={object.image} />}
        <div className={styles.nameRow}>
          <p className={styles.name} aria-live="polite">{photo ? "내 사진 스티커" : object.name}</p>
          <Chip icon="shuffle" className={styles.shuffle} onClick={shuffle}>랜덤</Chip>
        </div>
        {!photo && <p className={styles.hint}>옆으로 끌어서 돌려 볼 수 있어요</p>}
      </div>
      <ul className={styles.options}>
        {MILO_OUTFITS.map((o) => (
          <li key={o.code}>
            <button
              type="button"
              className={styles.option}
              aria-pressed={!photo && o.code === object.code}
              onClick={() => onSelect(o.code)}
            >
              <Art src={o.image} className={styles.tile} />
              <span className={styles.label}>{o.label}</span>
            </button>
          </li>
        ))}
        {sticker && (
          <li>
            <button type="button" className={styles.option} aria-pressed={Boolean(photo)} onClick={() => onSelect(PHOTO_DESIGN)}>
              <Art src={sticker} className={styles.tile} onExpired={onStickerExpired} />
              <span className={styles.label}>사진</span>
            </button>
          </li>
        )}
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
