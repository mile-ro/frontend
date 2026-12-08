"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { copyText } from "@/shared/lib/copy-text";
import { canShareFile, drawStoryCard } from "@/shared/lib/story-card";
import { BottomSheet, Button, CaptureView, LinkBox, SheetActions, SheetHead } from "@/shared/ui";
import styles from "./ShareStorySheet.module.css";

/**
 * C03-s 스토리에 올리기 (Figma v3.3 3293:50051). 스토리 카드 이미지 + 공유 링크.
 * - 파일 공유가 되는 브라우저: 「인스타 스토리에 올리기」 한 번에 링크 복사 + 카드 공유창.
 *   공유창에서 인스타 스토리를 고르면 카드가 깔리고, 링크는 이미 복사돼 있어 링크 스티커에 붙여 넣기만 하면 돼요
 *   (12/3 iOS 인스타 · 카톡 인앱에서 확인, webview-test ①)
 * - 안 되는 브라우저(안드로이드 인스타 인앱): 공유창 · 내려받기 · 길게 눌러 저장이 모두 안 돼요
 *   (12/7 갤럭시, webview-test/save.html). 그래서 「크게 보기」로 카드를 화면 가득 띄우고 캡처하게 해요.
 *   캡처는 어느 폰 · 어느 앱에서나 돼요. 열 때 링크도 복사해 둬요
 * - 공유 링크는 언제든 다시 복사할 수 있어요 (관리 링크와 달라요)
 */
export function ShareStorySheet({ open, name, shareUrl, onClose }: { open: boolean; name: string; shareUrl: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<{ url: string; file: File } | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [full, setFull] = useState(false); // 캡처용 크게 보기

  useEffect(() => {
    if (!open || !box.current) return;
    let url = "";
    let gone = false;
    drawStoryCard({ eyebrow: `${name}의 마일맵`, title: "크리스마스 편지를\n남겨 주세요", imageSrc: "/seasons/christmas/welcome-letter.png" }, box.current)
      .then((blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        setCard({ url, file: new File([blob], "milero-story.png", { type: "image/png" }) });
      })
      .catch(() => {}); // 못 그리면 카드 없이 링크만
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setCard(null);
      setFull(false);
    };
  }, [open, name]);

  const copyLink = async () => {
    const ok = await copyText(shareUrl);
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(null), 2000);
    return ok;
  };
  const copy = async () => {
    if (await copyLink()) track("share_link_share", { method: "copy" });
  };
  // 링크를 먼저 복사해 두고 카드 공유창을 연다. 카드는 시트가 열릴 때 미리 그려 둬서 누른 직후 바로 열려요
  const shareToStory = async () => {
    if (!card) return;
    await copyLink();
    navigator.share({ files: [card.file] }).then(() => track("share_link_share", { method: "story_card" })).catch(() => {}); // 사용자가 공유창을 닫아도 그대로
  };
  const showFull = async () => {
    await copyLink(); // 캡처해서 스토리에 올린 뒤 바로 링크 스티커에 붙일 수 있게
    setFull(true);
    track("share_link_share", { method: "story_capture" });
  };
  const canShare = !!card && canShareFile(card.file);

  return (
    <>
      <BottomSheet open={open} onClose={onClose} label="스토리에 올리기">
        <SheetHead
          title="스토리에 올리기"
          description={canShare
            ? "링크가 복사되고 공유창이 열려요. 인스타 스토리를 고른 뒤 링크 스티커에 붙여 넣어요"
            : "카드를 크게 띄워 화면을 캡처해 스토리에 올리고, 링크 스티커에 붙여 넣어요"}
        />
        <div ref={box} className={styles.preview}>
          {/* blob 주소라 next/image 최적화를 거치지 않아요 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {card && <img src={card.url} alt={`${name}의 마일맵 스토리 이미지`} />}
        </div>
        <LinkBox kind="share" url={shareUrl} onCopy={copy} />
        {copied === false && <p className={styles.alert} role="alert">복사가 안 되는 브라우저예요. 위 링크를 길게 눌러 복사해 주세요</p>}
        <SheetActions>
          {/* 주 동작은 하나: 공유창이 되면 「인스타 스토리에 올리기」, 안 되면 「크게 보기」. 링크 복사는 보조 */}
          {canShare && <Button variant="neutral" onClick={shareToStory}>인스타 스토리에 올리기</Button>}
          {!canShare && card && <Button variant="neutral" onClick={showFull}>크게 보기</Button>}
          <Button variant={card ? "secondary" : "neutral"} onClick={copy}>{copied ? "링크 복사 완료" : "링크 복사"}</Button>
        </SheetActions>
      </BottomSheet>
      {/* 시트는 transform 이 있어서 fixed 가 화면 기준이 안 돼요. 그래서 시트 밖에 둬요 */}
      {open && full && card && (
        <CaptureView
          src={card.url}
          alt={`${name}의 마일맵 스토리 이미지`}
          hint={copied === false ? "화면을 캡처해 주세요 · 누르면 닫혀요" : "링크 복사 완료 · 화면을 캡처해 주세요 · 누르면 닫혀요"}
          onClose={() => setFull(false)}
        />
      )}
    </>
  );
}
