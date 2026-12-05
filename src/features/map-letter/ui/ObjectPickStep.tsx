"use client";

import type { ReactNode } from "react";
import { CHRISTMAS_OBJECTS, type ChristmasObject, type ObjectCode } from "@/seasons/christmas/objects";
import { Button, Icon, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import styles from "./ObjectPickStep.module.css";

/**
 * A03 담을 오브제 고르기 (Figma v3.3 3293:50794). 큰 미리보기 + 아래 다섯 칸(봉투 · 붕어빵 · 양말 · 눈사람 · 사진).
 * 화면만 그려요. 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 * - 3D 그림이 아직 없어서 Figma 처럼 빈 자리(점선)와 이름만 보여요
 * - 「사진」은 내 사진으로 스티커 만들기(A03-b)로 가요
 */
export function ObjectPickStep({ selected, onSelect, onPhoto, onBack, onDone, saving, toast }: {
  selected: ChristmasObject;
  onSelect: (code: ObjectCode) => void;
  onPhoto: () => void;
  onBack: () => void;
  onDone: () => void;
  saving: boolean;
  toast: ReactNode;
}) {
  return (
    <ScreenLayout
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center>{"무엇에 담아\n보낼까요?"}</ScreenTitle>}
      cta={
        <>
          {toast}
          <Button onClick={onDone} aria-busy={saving || undefined}>{selected.name}에 담기</Button>
        </>
      }
    >
      <div className={styles.stage}>
        <ObjectArt object={selected} className={styles.preview} />
        <div className={styles.floor} aria-hidden />
        <p className={styles.name} aria-live="polite">{selected.name}</p>
      </div>
      <ul className={styles.options}>
        {CHRISTMAS_OBJECTS.map((o) => (
          <li key={o.code}>
            <button
              type="button"
              className={styles.option}
              aria-pressed={o.code === selected.code}
              onClick={() => onSelect(o.code)}
            >
              <ObjectArt object={o} className={styles.tile} />
              {o.name}
            </button>
          </li>
        ))}
        <li>
          <button type="button" className={styles.option} onClick={onPhoto}>
            <span className={styles.tile} data-add>
              <Icon name="plus" size={20} />
            </span>
            사진
          </button>
        </li>
      </ul>
    </ScreenLayout>
  );
}

/** 오브제 그림. 아직 없으면 점선 빈 자리 (Figma Slot) */
function ObjectArt({ object, className }: { object: ChristmasObject; className: string }) {
  return (
    <span className={className} data-empty={object.image ? undefined : true}>
      {object.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={object.image} alt="" draggable={false} />
      )}
    </span>
  );
}
