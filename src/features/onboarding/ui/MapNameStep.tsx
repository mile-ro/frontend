"use client";

import { useId } from "react";
import { mapTitle } from "@/entities/christmas-map/lib/map-title";
import { Button, ScreenLayout, ScreenTitle, TextField, TopBar, useToast } from "@/shared/ui";
import { checkMapName, MAP_NAME_MAX, mapNameMessage } from "../lib/map-name";
import styles from "./MapNameStep.module.css";

const EXAMPLE = "혜지";

/**
 * A02 마일맵 이름. 닉네임과 마일맵 이름은 하나예요. 이메일 입력 없음.
 * API 를 부르지 않고 이름만 다음 단계(A07 위치)로 넘겨요. 마일맵은 A07 에서 이름과 위치를 함께 보내 만들어요.
 * 이름은 부모(app/start)가 들고 있어서 A07 에서 돌아와도 그대로예요.
 */
export function MapNameStep({ name, onNameChange, onNext, onBack }: {
  name: string;
  onNameChange: (name: string) => void;
  onNext: (name: string) => void;
  onBack: () => void;
}) {
  const formId = useId();
  const { toast, show } = useToast();
  const problem = checkMapName(name);
  const shown = name.trim();

  return (
    <ScreenLayout
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle>이름부터 정해요</ScreenTitle>}
      cta={
        <>
          {toast}
          <Button type="submit" form={formId} aria-disabled={problem ? true : undefined}>다음</Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (problem) return show(mapNameMessage[problem]);
          onNext(shown);
        }}
      >
        <TextField
          label="마일맵 이름"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={EXAMPLE}
          maxLength={MAP_NAME_MAX}
          autoComplete="nickname"
          enterKeyHint="next"
        />
      </form>

      {/* 이름 표지판 스티커 자리 (1:1 투명 PNG, 에셋이 오면 채워요) */}
      <div className={styles.slot} aria-hidden />

      <p className={styles.preview} aria-live="polite">
        <span className={styles.previewLabel}>친구들에게는</span>
        <strong className={styles.previewTitle} data-example={shown ? undefined : true}>{mapTitle(shown || EXAMPLE)}</strong>
      </p>
    </ScreenLayout>
  );
}
