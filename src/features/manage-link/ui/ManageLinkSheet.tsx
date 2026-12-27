"use client";

import Script from "next/script";
import { useState } from "react";
import { copyText } from "@/shared/lib/copy-text";
import { Button, Dialog, LinkBox, SendToMeHowTo, SheetActions } from "@/shared/ui";
import { KAKAO_SDK_SRC, KAKAO_TO_ME, kakaoEnabled, manageKakaoText, sendToKakao } from "@/shared/lib/kakao";
import styles from "./ManageLinkSheet.module.css";

export type ManageLinkSaved = "copied" | "kakao";

/**
 * A5 관리 링크 저장 카드 (Figma 3293:49647 다음 카드). 관리 링크를 새로 받은 직후(renewed)에 써요.
 * 관리 링크 원본은 이 카드에서만 볼 수 있어요(서버엔 해시만). 그래서 저장하기 전에는 딤 · Esc 로 닫히지 않고
 * 「카톡 「나와의 채팅」에 보내면 닫을 수 있어요」를 알려요.
 * - 링크는 보여 주지 않고 카톡 「나와의 채팅」으로만 보내요(KAKAO_TO_ME). 위에는 보내는 법을 짧은 동작(SendToMeHowTo)으로 보여 줘요 (#178)
 * - 카카오는 실제로 보냈는지 알려 주지 않아요. 공유창을 연 뒤에는 「닫기」(보냈다면) · 「카카오톡 다시 열기」를 둬요
 * - 공유창이 안 뜨면(키 없음 · 인앱에서 막힘) 링크를 복사하고 「나와의 채팅」에 붙여넣으라고 알려요. 복사도 막히면 그때만 링크 칸을 꺼내 길게 눌러 복사하게 해요
 * - 문구: 개봉 전(기본)은 「12월 25일에 이 링크로 열어요」, 개봉 뒤(opened, 열어 본 뒤 새로 받을 때)는 날짜 없이 「이 링크로 언제든 열어요」
 */
export function ManageLinkSheet({ manageUrl, renewed = false, opened = false, openDate = "12월 25일", visitAt = "크리스마스에", copyable = false, onSaved, onClose }: {
  manageUrl: string;
  renewed?: boolean;
  opened?: boolean; // 12/25 이후(개봉 뒤)에 열린 카드면 「12월 25일에 열어요」 대신 개봉 뒤 문구예요
  openDate?: string; // 편지가 열리는 날 (프리소마 행사는 「12월 29일 0시」)
  visitAt?: string;
  copyable?: boolean; // 「링크 복사하기」를 처음부터 보여 줘요. 카톡으로 못 넘어가는 시크릿 창에서도 링크를 챙길 수 있어요 (프리소마 행사)
  onSaved: (how: ManageLinkSaved) => void;
  onClose: () => void;
}) {
  const [canClose, setCanClose] = useState(false); // 카톡을 열었거나, 카톡 · 복사가 막혀 다른 길이 남았을 때만 닫을 수 있어요
  const [copyFailed, setCopyFailed] = useState(false);
  const [nudge, setNudge] = useState(false); // 저장 전에 닫으려 했어요
  const [kakaoFellBack, setKakaoFellBack] = useState(false);
  const [copied, setCopied] = useState(false); // 「링크 복사하기」를 직접 눌러 복사했어요
  const [kakaoOpened, setKakaoOpened] = useState(false); // 카톡 공유창을 열었어요(보냈는지는 몰라요)

  // 카톡이 안 열릴 때만 복사로 대신해요. 복사도 막히면 그때만 링크 칸을 꺼내 길게 눌러 복사하게 해요
  const copy = async () => {
    if (await copyText(manageUrl)) {
      setCopyFailed(false);
      setKakaoFellBack(true);
    } else setCopyFailed(true);
    setCanClose(true);
  };

  const copyByButton = async () => {
    const ok = await copyText(manageUrl);
    setCopied(ok);
    setCopyFailed(!ok);
    setCanClose(true);
  };

  const kakao = () => {
    const message = manageKakaoText(null, opened ? "이 링크로 내 마일섬과 받은 편지를 열어요." : `${openDate}에 이 링크로 들어와 편지를 열어요.`);
    if (!sendToKakao(manageUrl, message)) return void copy();
    setKakaoOpened(true);
    setCanClose(true);
  };
  // 카톡에서 보내고 돌아와 「닫기」 · 대신 복사한 뒤 「닫기」
  const done = () => (kakaoOpened ? onSaved("kakao") : kakaoFellBack || copied ? onSaved("copied") : onClose());

  return (
    <Dialog
      open
      onClose={() => (canClose ? done() : setNudge(true))}
      art={<SendToMeHowTo />}
      title={opened ? "새 관리 링크로\n언제든 열어요" : renewed ? `새 관리 링크로\n${openDate}에 열어요` : `${openDate},\n이 링크로 열어요`}
      description={opened ? "카톡 「나와의 채팅」에 보내 두고\n내 마일섬과 편지를 다시 보러와요" : `카톡 「나와의 채팅」에 보내 두고\n${visitAt} 편지를 보러와요`}
    >
      {kakaoEnabled() && <Script src={KAKAO_SDK_SRC} strategy="lazyOnload" />}
      {copyFailed && <div className={styles.link}><LinkBox kind="manage" url={manageUrl} /></div>}
      {copied && <p className={styles.alert} role="status">링크를 복사했어요. 메모장이나 카톡 「나와의 채팅」에 붙여넣어 보관해 주세요</p>}
      {kakaoFellBack && !copyFailed && !copied && <p className={styles.alert} role="status">카톡을 열 수 없어 링크를 복사했어요. 「나와의 채팅」에 붙여넣어 보관해 주세요</p>}
      {copyFailed && <p className={styles.alert} role="alert">{copyable ? "링크를 복사하지 못했어요." : "카톡을 열 수 없는 브라우저예요."} 위 링크를 길게 눌러 복사해 「나와의 채팅」에 붙여넣어 주세요</p>}
      {kakaoOpened && !copied && !copyFailed && <p className={styles.alert} role="status">「나와의 채팅」에 보냈다면 「닫기」를 눌러 주세요</p>}
      {nudge && !canClose && <p className={styles.alert} role="alert">{copyable ? "카톡 「나와의 채팅」에 보내거나 링크를 복사하면 닫을 수 있어요" : "카톡 「나와의 채팅」에 보내면 닫을 수 있어요"}</p>}
      <SheetActions stack>
        {canClose ? (
          <>
            <Button variant="neutral" onClick={done}>닫기</Button>
            {kakaoOpened && <Button variant="text" onClick={kakao}>카카오톡 다시 열기</Button>}
          </>
        ) : (
          <Button variant="neutral" onClick={kakao}>{KAKAO_TO_ME}</Button>
        )}
        {copyable && <Button variant="text" onClick={copyByButton}>링크 복사하기</Button>}
      </SheetActions>
    </Dialog>
  );
}
