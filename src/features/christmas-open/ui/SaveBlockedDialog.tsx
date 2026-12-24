"use client";

import { useState } from "react";
import { copyText } from "@/shared/lib/copy-text";
import { otherBrowserUrl } from "@/shared/lib/other-browser";
import { Button, Dialog, LinkBox, SheetActions } from "@/shared/ui";

/**
 * 파일 저장이 막힌 인앱(카톡 · 안드로이드 인스타 등)에서 내 마일섬을 다른 브라우저로 넘겨요.
 * - 「다른 브라우저에서 열기」: 관리 링크로 편지 모아 보기까지 바로 가요(?to=letters)
 * - 「관리 링크 복사하기」: 위 버튼이 안 먹는 앱에서 붙여넣어 열어요. 복사도 막히면 링크 칸을 꺼내 길게 눌러 복사하게 해요
 * - manageUrl 이 없으면(새로고침 · 쿠키로 들어옴) 카톡의 관리 링크로 다시 들어오라고 알려요
 */
export function SaveBlockedDialog({ open, manageUrl, onClose }: { open: boolean; manageUrl: string | null; onClose: () => void }) {
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const close = () => { setCopied(null); onClose(); };
  const outside = open && manageUrl ? otherBrowserUrl(`${manageUrl}?to=letters`, navigator.userAgent) : null;
  const copy = async () => setCopied(manageUrl && (await copyText(manageUrl)) ? "ok" : "failed");

  return (
    <Dialog
      open={open}
      onClose={close}
      title={"여기서는 파일을\n저장할 수 없어요"}
      description={copied === "ok" ? "관리 링크를 복사했어요\n크롬이나 사파리에 붙여넣어요"
        : copied === "failed" ? "아래 링크를 길게 눌러 복사한 뒤\n크롬이나 사파리에서 열어 주세요"
        : outside ? "다른 브라우저로 열면\n바로 저장할 수 있어요"
        : manageUrl ? "관리 링크를 복사해서\n크롬이나 사파리에서 열어 주세요"
        : "카톡 「나와의 채팅」의 관리 링크를\n다시 눌러 들어온 뒤 저장해 주세요"}
    >
      {copied === "failed" && manageUrl && <div style={{ width: "100%" }}><LinkBox kind="manage" url={manageUrl} /></div>}
      <SheetActions stack>
        {outside && <Button onClick={() => window.location.assign(outside)}>다른 브라우저에서 열기</Button>}
        {manageUrl && <Button variant={outside ? "text" : undefined} onClick={copy}>{copied === "ok" ? "다시 복사하기" : "관리 링크 복사하기"}</Button>}
        <Button variant={manageUrl ? "text" : undefined} onClick={close}>{manageUrl ? "닫기" : "확인"}</Button>
      </SheetActions>
    </Dialog>
  );
}
