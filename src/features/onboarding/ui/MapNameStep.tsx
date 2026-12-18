"use client";

import { useId } from "react";
import Link from "next/link";
import { Button, Icon, ScreenLayout, ScreenTitle, TextField, TopBar, useToast } from "@/shared/ui";
import { checkMapName, MAP_NAME_MAX, mapNameMessage } from "../lib/map-name";
import { IslandPreview } from "./IslandPreview";
import styles from "./MapNameStep.module.css";

/**
 * A2 이름 정하기 (= 마일섬 이름, Figma 3293:49444). 배경은 편지 쓰기와 같은 밤하늘(theme sky).
 * API 를 부르지 않고 이름만 다음 단계(A3 위치)로 넘겨요. 마일섬은 A3 에서 이름과 위치를 함께 보내 만들어요.
 * 이름은 부모(app/start)가 들고 있어서 A3 에서 돌아와도 그대로예요. 입력하면 아래 「To. 이름」이 바로 바뀌어요
 * 아래에는 빈 3D 섬이 천천히 돌아요(#132)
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
      theme="sky"
      fit
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle sub="이 이름으로 편지를 주고받아요">{"이름을\n정해주세요"}</ScreenTitle>}
      cta={
        <>
          {toast}
          <Link href="/map" className={styles.exists}><Icon name="help" size={16} />이미 마일섬이 있으신가요?</Link>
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
          hint={`친구들에게 “To. ${name.trim() || "산타"}”로 보여요`}
          autoComplete="nickname"
          enterKeyHint="next"
        />
      </form>
      <IslandPreview />
    </ScreenLayout>
  );
}
