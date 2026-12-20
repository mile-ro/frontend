"use client";

import Script from "next/script";
import { useState } from "react";
import { copyText } from "@/shared/lib/copy-text";
import { Button, Dialog, LinkBox, PixelIcon, SheetActions } from "@/shared/ui";
import { KAKAO_SDK_SRC, KAKAO_TO_ME, MANAGE_LINK_WARNING, kakaoEnabled, manageKakaoText, sendToKakao } from "@/shared/lib/kakao";
import styles from "./ManageLinkSheet.module.css";

export type ManageLinkSaved = "copied";

/**
 * A5 관리 링크 저장 카드 (Figma 3293:49647 다음 카드). 마일섬을 만든 직후(A4 온보딩 다음)와 새로 받은 직후(renewed)에 써요.
 * 관리 링크 원본은 이 카드에서만 볼 수 있어요(서버엔 해시만). 그래서 복사가 확인되기 전에는 딤 · Esc 로 닫히지 않고
 * 「링크를 복사하면 닫을 수 있어요」를 알려요.
 * - 「카톡 「나와의 채팅」에 보내기」(KAKAO_TO_ME): 버튼 위 「나만」 경고와 카톡 글 첫 줄로 친구에게 보내지 않게 알려요 (#178). 카카오는 실제로 보냈는지 알려 주지 않아요. 그래서 공유창을 연 뒤에도 카드를 그대로 두고 복사를 기다려요.
 *   공유창이 안 뜨면(키 없음 · 인앱에서 막힘) 링크를 복사하고 「카톡을 열지 못해 복사했어요」를 알린 뒤 카드는 그대로 둬요
 * - 문구: 개봉 전(기본)은 「12월 25일에 이 링크로 열어요」, 개봉 뒤(opened, 열어 본 뒤 새로 받을 때)는 날짜 없이 「이 링크로 언제든 열어요」
 * - 「링크만 복사」 · 복사 아이콘: 복사가 막히면 링크를 길게 눌러 복사하라고 안내해요
 */
export function ManageLinkSheet({ manageUrl, renewed = false, opened = false, onSaved, onClose }: {
  manageUrl: string;
  renewed?: boolean;
  opened?: boolean; // 12/25 이후(개봉 뒤)에 열린 카드면 「12월 25일에 열어요」 대신 개봉 뒤 문구예요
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
      setKakaoFellBack(true); // 카톡이 안 열려 대신 복사했어요. 카드를 그대로 두고 알려요
      setCanClose(true);
      return;
    }
    setCopyFailed(true);
    setCanClose(true); // 복사가 막힌 브라우저: 링크 박스를 길게 눌러 복사하는 길만 남아요. 카드에 가두지 않아요
  };

  const kakao = () => {
    const message = manageKakaoText(null, opened ? "이 링크로 내 마일섬과 받은 편지를 열어요." : "12월 25일에 이 링크로 들어와 편지를 열어요.");
    if (!sendToKakao(manageUrl, message)) void copy(true);
  };

  return (
    <Dialog
      open
      onClose={() => (canClose ? onClose() : setNudge(true))}
      art={<PixelIcon name="key" size={84} />}
      title={opened ? "새 관리 링크로\n언제든 열어요" : renewed ? "새 관리 링크로\n12월 25일에 열어요" : "12월 25일,\n이 링크로 열어요"}
      description={opened ? "링크를 기억하기 쉬운 곳에 저장하고\n내 마일섬과 편지를 다시 보러와요" : "링크를 기억하기 쉬운 곳에 저장하고\n크리스마스에 편지를 보러와요"}
    >
      {kakaoEnabled() && <Script src={KAKAO_SDK_SRC} strategy="lazyOnload" />}
      <div className={styles.link}><LinkBox kind="manage" url={manageUrl} onCopy={() => void copy()} /></div>
      <p className={styles.warn}><PixelIcon name="key" size={16} /><span><b>나만 가지는 열쇠예요.</b> {MANAGE_LINK_WARNING}</span></p>
      {kakaoFellBack && !copyFailed && <p className={styles.alert} role="status">카톡을 열지 못해 링크를 복사했어요. 메모 앱 등에 붙여넣어 보관해 주세요</p>}
      {copyFailed && <p className={styles.alert} role="alert">복사가 안 되는 브라우저예요. 위 링크를 길게 눌러 복사해 주세요</p>}
      {nudge && !canClose && <p className={styles.alert} role="alert">링크를 복사하면 닫을 수 있어요</p>}
      <SheetActions stack>
        <Button variant="neutral" onClick={kakao}>{KAKAO_TO_ME}</Button>
        <Button variant="text" onClick={() => void copy()}>링크만 복사</Button>
        {canClose && <Button variant="text" onClick={onClose}>닫기</Button>}
      </SheetActions>
    </Dialog>
  );
}
