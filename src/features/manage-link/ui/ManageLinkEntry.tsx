"use client";

import { useState, type FormEvent } from "react";
import { Button, ScreenLayout, ScreenTitle, TextField } from "@/shared/ui";
import { extractManageToken } from "../lib/manage-token";
import styles from "./ManageLinkEntry.module.css";

/**
 * C09 · C10-b 관리 링크 붙여넣기 화면. 둘은 제목 · 안내 글만 달라요.
 * - C09: 쿠키 없이 /map 에 들어옴 → 「이 기기엔 마일맵이 없어요」. 힌트로 카톡 나와의 채팅을 안내해요
 * - C10-b: /m/토큰 이 쓸 수 없는 링크 → 「만료된 링크예요」. 가장 최근 링크로 열어 달라고 해요
 * 링크 전체를 붙여넣어도 토큰만 꺼내 써요. 열기에 실패하면 이유를 입력 아래에 보여 줘요(사과 없이, 다음 행동과 함께).
 */
export function ManageLinkEntry({ title, sub, hint, onOpen, opening, error, secondaryLabel, onSecondary }: {
  title: string;
  sub: string;
  hint?: string;
  onOpen: (token: string) => void;
  opening: boolean;
  error: string | null; // 서버가 알려 준 실패 이유
  secondaryLabel: string;
  onSecondary: () => void;
}) {
  const [value, setValue] = useState("");
  const [emptyHint, setEmptyHint] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (opening) return;
    const token = extractManageToken(value);
    setEmptyHint(!token);
    if (token) onOpen(token);
  };

  const message = emptyHint ? "관리 링크를 붙여넣어 주세요" : error;

  return (
    <ScreenLayout
      theme="light"
      top={<div className={styles.art} aria-hidden>봉투 캐릭터 3D</div>}
      title={<ScreenTitle center sub={sub}>{title}</ScreenTitle>}
      cta={
        <>
          <Button type="submit" form="manage-link-form" aria-disabled={opening}>{opening ? "여는 중" : "열기"}</Button>
          <Button variant="text" onClick={onSecondary}>{secondaryLabel}</Button>
        </>
      }
    >
      <form id="manage-link-form" onSubmit={submit} className={styles.form}>
        <TextField
          label="관리 링크"
          placeholder="milero.kr/m/..."
          value={value}
          onChange={(e) => { setValue(e.target.value); setEmptyHint(false); }}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="url"
          enterKeyHint="go"
          hint={message ?? hint}
          aria-invalid={message ? true : undefined}
        />
        {message && <p role="alert" className={styles.sr}>{message}</p>}
      </form>
    </ScreenLayout>
  );
}
