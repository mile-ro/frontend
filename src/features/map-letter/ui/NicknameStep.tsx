"use client";

import { useId, type ReactNode } from "react";
import { Button, Chip, ScreenLayout, ScreenTitle, TextField, TopBar } from "@/shared/ui";
import { NICKNAME_MAX } from "../api/use-save-nickname";
import styles from "./NicknameStep.module.css";

/**
 * B 닉네임 정하기 (Figma 「A2 이름설정」 방문자 쪽). 편지 남기기의 첫 단계예요.
 * 처음에는 서버가 뽑아 둔 이름이 들어 있고, 직접 고치거나 「랜덤 뽑기」로 새로 뽑을 수 있어요.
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
  const formId = useId();
  const shown = nickname.trim() || "산타";
  return (
    <ScreenLayout
      backdrop="paper-dots"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle sub="이 닉네임으로 편지를 보내요">{"닉네임을\n정해주세요"}</ScreenTitle>}
      cta={
        <>
          {toast}
          <Button type="submit" form={formId} aria-disabled={!nickname.trim() || undefined} aria-busy={saving || undefined}>다음</Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onNext();
        }}
      >
        <TextField
          label="이름"
          value={nickname}
          onChange={(e) => onNicknameChange(e.target.value)}
          placeholder="산타"
          maxLength={NICKNAME_MAX}
          autoComplete="nickname"
          enterKeyHint="next"
        />
        <div className={styles.row}>
          <p className={styles.hint}>{`${to}에게 “From. ${shown}”로 보여요`}</p>
          <Chip icon="shuffle" className={styles.random} onClick={onRandom} aria-busy={randomizing || undefined}>랜덤 뽑기</Chip>
        </div>
      </form>
    </ScreenLayout>
  );
}
