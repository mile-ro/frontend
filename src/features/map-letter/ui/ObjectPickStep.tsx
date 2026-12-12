"use client";

import { STICKER_ACCEPT } from "./StickerStep";
import type { ReactNode } from "react";
import { DEFAULT_OBJECT, MILO_OUTFITS, type EnvelopeChoice } from "@/seasons/christmas/objects";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import { MiloStage } from "./MiloStage";
import styles from "./ObjectPickStep.module.css";

/**
 * B2 편지를 맡길 마일로 고르기 (#102). 화면 전체가 밤하늘에 떠 있는 3D 눈섬이고(MiloStage), 아래 글자 칸으로 옷을 골라요:
 * 마일로(기본) · 산타 · 눈사람 · 루돌프 · 붕어빵. 고를 때마다 마일로가 섬 위로 다시 떨어지며 나타나요.
 * 여기서 고른 옷의 편지지가 편지 쓰기(B5)에 자동으로 나와요.
 * 화면만 그려요. 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 */
export function ObjectPickStep({ selected, onSelect, onBack, onDone, saving, toast }: {
  selected: EnvelopeChoice;
  onSelect: (selection: EnvelopeChoice | File) => void;
  onBack: () => void;
  onDone: () => void;
  saving: boolean;
  toast: ReactNode;
}) {
  const milo = MILO_OUTFITS.find((o) => o.code === selected) ?? MILO_OUTFITS.find((o) => o.code === DEFAULT_OBJECT)!;
  return (
    <ScreenLayout
      theme="map" // 빈 자리 터치는 뒤의 3D 무대로 (끌어 돌리기 · 당겨 보기)
      background={<MiloStage outfit={milo.outfit} image={milo.image} />}
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="지도 위 내 편지가 이렇게 보여요">{"내 편지를 누구에게\n맡길까요?"}</ScreenTitle>}
      cta={
        <>
          <div className={styles.toastAt}>{toast}</div>
          <div className={styles.options} role="radiogroup" aria-label="마일로 옷">
            {MILO_OUTFITS.map((o) => (
              <button
                key={o.code}
                type="button"
                role="radio"
                aria-checked={o.code === milo.code}
                className={styles.option}
                onClick={() => onSelect(o.code)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <label className={styles.photo}>
            <input
              type="file"
              accept={STICKER_ACCEPT}
              disabled={saving}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) onSelect(file);
              }}
            />
            내 사진으로 만들기
          </label>
          <Button onClick={onDone} aria-busy={saving || undefined}>{`${milo.label} 요정에게 보내기`}</Button>
        </>
      }
    />
  );
}
