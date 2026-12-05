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
 * 관리 링크 원본은 이 시트에서만 볼 수 있어요(서버엔 해시만). 그래서 저장을 한 번 해 보기 전에는 딤 · Esc 로 닫히지 않아요.
 * - 「카카오톡 나에게 보내기」: 카카오는 실제로 보냈는지 알려 주지 않아요. 그래서 공유창을 연 뒤에도 시트를 그대로 두고,
 *   사용자가 「닫기」(또는 딤 · Esc)로 닫아요. 공유창이 안 뜨면(키 없음 · 인앱에서 막힘) 링크 복사로 대신해요
 * - 「링크만 복사」 · 복사 아이콘: 복사가 막히면 링크를 길게 눌러 복사하라고 안내해요
 */
export function ManageLinkSheet({ manageUrl, renewed = false, onSaved, onClose }: {
  manageUrl: string;
  renewed?: boolean;
  onSaved: (how: ManageLinkSaved) => void;
  onClose: () => void;
}) {
  const [tried, setTried] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async () => {
    setTried(true);
    if (await copyText(manageUrl)) return onSaved("copied");
    setCopyFailed(true);
  };

  const kakao = () => {
    setTried(true);
    if (!sendToKakao(manageUrl, "내 마일맵 관리 링크예요. 12월 25일에 이 링크로 편지를 열어요.")) void copy();
  };

  return (
    <BottomSheet open label="관리 링크 저장" onClose={() => tried && onClose()}>
      {kakaoEnabled() && <Script src={KAKAO_SDK_SRC} strategy="lazyOnload" />}
      <SheetHead title={renewed ? "새 관리 링크, 꼭 챙겨요" : "관리 링크, 꼭 챙기세요!"} description="12월 25일에 이 링크로 편지를 볼 수 있어요" />
      <LinkBox kind="manage" url={manageUrl} onCopy={copy} />
      {copyFailed && <p className={styles.alert} role="alert">복사가 안 되는 브라우저예요. 위 링크를 길게 눌러 복사해 주세요</p>}
      <SheetActions stack>
        <Button variant="neutral" onClick={kakao}>카카오톡 나에게 보내기</Button>
        <Button variant="text" onClick={copy}>링크만 복사</Button>
        {tried && <Button variant="text" onClick={onClose}>닫기</Button>}
      </SheetActions>
    </BottomSheet>
  );
}
