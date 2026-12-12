"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import { NICKNAME_MAX } from "../api/use-save-nickname";
import { useMiloStage } from "./MiloStage";
import { NamePlate } from "./NamePlate";
import styles from "./NicknameStep.module.css";

/**
 * B 닉네임 정하기 (#106). 오브제 담기 다음 단계예요.
 * 카메라가 마일로에게 다가가고, 머리 위에 이름표가 떠요. 게임 캐릭터 이름 정하기처럼 이름표를 눌러 바로 고치고,
 * 🎲 로 새 이름을 뽑아요(서버가 뽑아 바로 저장). 글자를 칠 때마다 마일로가 살짝 끄덕이고, 새 이름을 받으면 폴짝 뛰어요.
 * 화면만 그려요. 저장 · 다음 단계는 app/c/[mapId]/write 에서 조합해요.
 */
export function NicknameStep({ to, nickname, onNicknameChange, onRandom, randomizing, onNext, onBack, saving, toast }: {
  to: string;
  nickname: string;
  onNicknameChange: (nickname: string) => void;
  onRandom: () => void;
  randomizing: boolean;
  onNext: () => void; // 비었으면 부르는 쪽이 토스트로 알려요
  onBack: () => void;
  saving: boolean;
  toast: ReactNode;
}) {
  const stage = useMiloStage();
  const shown = nickname.trim() || "산타";
  // 🎲 뽑기가 끝나면 폴짝 (직접 고칠 때는 글자마다 살짝 끄덕여요)
  const wasRolling = useRef(false);
  useEffect(() => {
    if (wasRolling.current && !randomizing) stage.hop();
    wasRolling.current = randomizing;
  }, [randomizing, stage]);

  return (
    <ScreenLayout
      theme="stage"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="이름표를 눌러 바꿀 수 있어요">닉네임을 정해 주세요</ScreenTitle>}
      cta={
        <>
          {toast}
          <p className={styles.hint}>{`${to}에게 “From. ${shown}”로 보여요`}</p>
          <Button onClick={onNext} aria-disabled={!nickname.trim() || undefined} aria-busy={saving || undefined}>다음</Button>
        </>
      }
    >
      <NamePlate
        value={nickname}
        max={NICKNAME_MAX}
        onChange={(v) => { onNicknameChange(v); stage.hop(true); }}
        onSubmit={onNext}
        onRandom={onRandom}
        rolling={randomizing}
      />
    </ScreenLayout>
  );
}
