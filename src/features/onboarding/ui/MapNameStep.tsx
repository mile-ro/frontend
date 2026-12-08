"use client";

import { useId } from "react";
import Link from "next/link";
import { MonoMapBackdrop } from "@/entities/christmas-map/ui/MonoMapBackdrop";
import { Button, ScreenLayout, ScreenTitle, TextField, TopBar, useToast } from "@/shared/ui";
import { checkMapName, MAP_NAME_MAX, mapNameMessage } from "../lib/map-name";
import styles from "./MapNameStep.module.css";

/**
 * A02 내 이름 (= 마일맵 이름). 이메일 입력 없음.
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

  return (
    <ScreenLayout
      background={<MonoMapBackdrop />}
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle sub="이 이름으로 편지를 주고받아요">{"친구들에게 보일\n내 이름을 정해주세요"}</ScreenTitle>}
      cta={
        <>
          {toast}
          <Button type="submit" form={formId} aria-disabled={problem ? true : undefined}>다음</Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (problem) return show(mapNameMessage[problem]);
          onNext(name.trim());
        }}
      >
        <TextField
          label="내 이름"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="산타"
          maxLength={MAP_NAME_MAX}
          hint={`${name.length}/${MAP_NAME_MAX}`}
          autoComplete="nickname"
          enterKeyHint="next"
        />
        <Link href="/map" className={styles.exists}>이미 마일맵이 있어요</Link>
      </form>
    </ScreenLayout>
  );
}
