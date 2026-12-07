"use client";

import Script from "next/script";
import { useState } from "react";
import { copyText } from "@/shared/lib/copy-text";
import { BottomSheet, Button, LinkBox, SheetActions, SheetHead } from "@/shared/ui";
import { KAKAO_SDK_SRC, kakaoEnabled, sendToKakao } from "../lib/kakao";
import styles from "./ManageLinkSheet.module.css";

export type ManageLinkSaved = "copied";

/**
 * C00 관리 링크 저장 시트. 마일맵을 만든 직후와 새로 받은 직후(renewed)에 써요.
 * 관리 링크 원본은 이 시트에서만 볼 수 있어요(서버엔 해시만). 그래서 복사가 확인되기 전에는 딤 · Esc · 닫기가 없어요.
 * - 「카카오톡 나에게 보내기」: 카카오는 실제로 보냈는지 알려 주지 않아요. 그래서 공유창을 연 뒤에도 시트를 그대로 두고 복사를 기다려요.
 *   공유창이 안 뜨면(키 없음 · 인앱에서 막힘) 링크를 복사하고 「카톡을 열지 못해 복사했어요」를 알린 뒤 시트는 그대로 둬요
 * - 「링크만 복사」 · 복사 아이콘: 복사가 막히면 링크를 길게 눌러 복사하라고 안내해요
 */
export function ManageLinkSheet({ manageUrl, renewed = false, onSaved, onClose }: {
  manageUrl: string;
  renewed?: boolean;
  onSaved: (how: ManageLinkSaved) => void;
  onClose: () => void;
}) {
  const [canClose, setCanClose] = useState(false); // 복사가 됐거나, 복사가 막혀 길게 눌러 복사하게 된 뒤에만 닫을 수 있어요
  const [copyFailed, setCopyFailed] = useState(false);
  const [nudge, setNudge] = useState(false); // 저장 전에 닫으려 했어요
  const [kakaoFellBack, setKakaoFellBack] = useState(false);

  const copy = async (fromKakao = false) => {
    if (await copyText(manageUrl)) {
      setCopyFailed(false);
      if (!fromKakao) return onSaved("copied");
      setKakaoFellBack(true); // 카톡이 안 열려 대신 복사했어요. 시트를 그대로 두고 알려요
      setCanClose(true);
      return;
    }
    setCopyFailed(true);
    setCanClose(true); // 복사가 막힌 브라우저: 링크 박스를 길게 눌러 복사하는 길만 남아요. 시트에 가두지 않아요
  };

  const kakao = () => {
    if (!sendToKakao(manageUrl, "내 마일맵 관리 링크예요. 12월 25일에 이 링크로 편지를 열어요.")) void copy(true);
  };

  return (
    <BottomSheet open label="관리 링크 저장" onClose={() => (canClose ? onClose() : setNudge(true))}>
      {kakaoEnabled() && <Script src={KAKAO_SDK_SRC} strategy="lazyOnload" />}
      <SheetHead title={renewed ? "새 관리 링크, 꼭 챙겨요" : "관리 링크, 꼭 챙기세요!"} description="12월 25일에 편지를 여는 열쇠예요" />
      <LinkBox kind="manage" url={manageUrl} onCopy={() => void copy()} />
      {kakaoFellBack && !copyFailed && <p className={styles.alert} role="status">카톡을 열지 못해 링크를 복사했어요. 메모 앱 등에 붙여넣어 보관해 주세요</p>}
      {copyFailed && <p className={styles.alert} role="alert">복사가 안 되는 브라우저예요. 위 링크를 길게 눌러 복사해 주세요</p>}
      {nudge && !canClose && <p className={styles.alert} role="alert">먼저 링크를 저장해 주세요. 복사하면 닫을 수 있어요</p>}
      <SheetActions stack>
        <Button variant="neutral" onClick={kakao}>카카오톡 나에게 보내기</Button>
        <Button variant="text" onClick={() => void copy()}>링크만 복사</Button>
        {canClose && <Button variant="text" onClick={onClose}>닫기</Button>}
      </SheetActions>
    </BottomSheet>
  );
}
