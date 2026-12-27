"use client";

import { useState, type FormEvent } from "react";
import { Button, ScreenLayout, ScreenTitle, TextField } from "@/shared/ui";
import { extractManageToken } from "../lib/manage-token";
import { useSiteHost } from "@/shared/lib/site-host";
import styles from "./ManageLinkEntry.module.css";
import { MiloFace } from "@/seasons/ui/MiloFace";

/**
 * D1 · D3 관리 링크 붙여넣기 화면 (Figma D: 관리링크로 되찾기). 둘은 제목 · 안내 글만 달라요. 404 와 같은 밤하늘 + 시무룩한 픽셀 마일로(#124)
 * (코드 주석의 옛 이름: C09 = D1, C10-b = D3)
 * - C09: 쿠키 없이 /map 에 들어옴 → 「이 기기엔 마일섬이 없어요」. 힌트로 카톡 나와의 채팅을 안내해요
 * - C10-b: /m/토큰 이 쓸 수 없는 링크 → 「만료된 링크예요」. 가장 최근 링크로 열어 달라고 해요
 * 링크 전체를 붙여넣어도 토큰만 꺼내 써요. 열기에 실패하면 이유를 입력 아래에 보여 줘요(사과 없이, 다음 행동과 함께).
 */
const problemText = {
  empty: "관리 링크를 붙여넣어 주세요",
  "share-link": "친구에게 보내는 공유 링크예요. 카톡 나와의 채팅에 저장한 관리 링크를 붙여넣어 주세요",
  invalid: "관리 링크가 아닌 것 같아요. 카톡 나와의 채팅에서 /m/ 이 들어간 링크를 찾아 붙여넣어 주세요",
};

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
  const siteHost = useSiteHost();
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<"empty" | "share-link" | "invalid" | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (opening) return;
    const r = extractManageToken(value);
    setProblem(r.ok ? null : r.reason);
    if (r.ok) onOpen(r.token);
  };

  const message = problem ? problemText[problem] : error;

  return (
    <ScreenLayout
      theme="sky"
      top={<MiloFace size={112} className={styles.art} />}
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
          placeholder={`${siteHost}/m/...`}
          value={value}
          onChange={(e) => { setValue(e.target.value); setProblem(null); }}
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
