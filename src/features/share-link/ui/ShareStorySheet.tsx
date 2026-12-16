"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { copyText } from "@/shared/lib/copy-text";
import { canShareFile, drawStoryCard } from "@/shared/lib/story-card";
import { BottomSheet, Button, CaptureView, LinkBox, SheetActions, SheetHead, useToast } from "@/shared/ui";
import styles from "./ShareStorySheet.module.css";

/**
 * A6-s 스토리에 올리기 (Figma A6-s1 iOS · A6-s Android). 「편지 받기」를 누르면 떠요(#124: 스토리 카드는 이 시트 안에만 있어요).
 * 스토리 카드 이미지(지금 내 섬 모습)를 크게 보여 주고, 링크는 복사가 막혔을 때만 링크 박스로 보여요.
 * - 파일 공유가 되는 브라우저(A6-s1): 이미지를 꾹 눌러 저장할 수 있어요. 「스토리 올리기」 한 번에 링크 복사(A6-s2 토스트) + 카드 공유창.
 *   공유창에서 인스타 스토리를 고르면 카드가 깔리고, 링크는 이미 복사돼 있어 링크 스티커에 붙여 넣기만 하면 돼요
 *   (12/3 iOS 인스타 · 카톡 인앱에서 확인, webview-test ①)
 * - 안 되는 브라우저(안드로이드 인스타 인앱): 공유창 · 내려받기 · 길게 눌러 저장이 모두 안 돼요
 *   (12/7 갤럭시, webview-test/save.html). 그래서 이미지를 누르면 카드를 화면 가득 띄워(A6-s1 Android) 캡처하게 해요(링크도 같이 복사).
 *   「스토리 올리기」는 링크를 복사하고 공유창을 열고, 공유창이 없거나 막히면 같은 전체화면으로 이어져요(사용자가 닫은 경우는 그대로).
 *   캡처는 어느 폰 · 어느 앱에서나 돼요. 안내 문구는 2초 뒤 사라져요(shared/ui/CaptureView)
 * - 공유 링크는 언제든 다시 복사할 수 있어요 (관리 링크와 달라요)
 */
export function ShareStorySheet({ open, name, shareUrl, image, onClose }: {
  open: boolean; name: string; shareUrl: string;
  image?: string; // 카드 가운데 그림: 지금 섬 모습(MapScene 스냅숏). 없으면 그림 없이 글자만
  onClose: () => void;
}) {
  const { toast, show } = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<{ url: string; file: File } | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [full, setFull] = useState(false); // 캡처용 크게 보기

  useEffect(() => {
    if (!open || !box.current) return;
    let url = "";
    let gone = false;
    drawStoryCard({ eyebrow: `${name}의 마일섬`, title: "크리스마스 편지를\n남겨 주세요", imageSrc: image }, box.current)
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
  }, [open, name, image]);

  const copyLink = async (notify = true) => {
    const ok = await copyText(shareUrl);
    setCopied(ok); // 실패하면 링크 박스를 보여 길게 눌러 복사하게 해요
    if (ok && notify) show("링크가 복사됐어요", { done: true });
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
    await copyLink(false); // 캡처해서 스토리에 올린 뒤 바로 링크 스티커에 붙일 수 있게. 토스트는 캡처에 찍히니 띄우지 않아요
    setFull(true);
    track("share_link_share", { method: "story_capture" });
  };
  const canShare = !!card && canShareFile(card.file);
  // Android 「스토리 올리기」: 링크를 복사하고 공유창(링크)을 열어요. 공유창이 없거나 막힌 브라우저(인앱)는 캡처용 크게 보기로 이어져요
  // 복사는 조용히 해 두고(복사 토스트가 공유창에 가려지고, 막히면 캡처에 찍히니까), 공유창을 마친 뒤에만 알려요
  const shareLink = async () => {
    if (typeof navigator.share !== "function") return void showFull();
    const copied = await copyLink(false);
    try {
      await navigator.share({ url: shareUrl });
      track("share_link_share", { method: "copy" });
      if (copied) show("링크가 복사됐어요", { done: true }); // 공유창을 마친 뒤 시트로 돌아왔을 때
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setFull(true); // 막힌 거면 캡처로: 토스트 없이. 링크는 이미 복사됐어요
      else if (copied) show("링크가 복사됐어요", { done: true }); // 공유창만 닫았어요
    }
  };

  return (
    <>
      <BottomSheet open={open} onClose={onClose} label="스토리에 올리기">
        <SheetHead
          title="편지 받기"
          center={false}
          description={canShare
            ? "이미지를 꾹 눌러 저장하고\n링크를 인스타 스토리 스티커에 붙여넣어주세요"
            : "이미지를 눌러 캡쳐하고\n링크를 인스타 스토리 스티커에 붙여넣어주세요"}
        />
        <div ref={box} className={styles.preview}>
          {/* blob 주소라 next/image 최적화를 거치지 않아요. 공유가 안 되는 브라우저는 눌러서 캡처용 크게 보기로 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {card && <img src={card.url} alt={`${name}의 마일섬 스토리 이미지`} onClick={canShare ? undefined : () => void showFull()} />}
        </div>
        {copied === false && (
          <>
            <LinkBox kind="share" url={shareUrl} onCopy={copy} />
            <p className={styles.alert} role="alert">복사가 안 되는 브라우저예요. 위 링크를 길게 눌러 복사해 주세요</p>
          </>
        )}
        <SheetActions>
          {canShare && <Button variant="neutral" onClick={shareToStory}>스토리 올리기</Button>}
          {/* 공유창이 없는 브라우저(Android): 이미지를 누르면 캡처용 크게 보기, 버튼은 링크 복사 뒤 공유(막히면 크게 보기). iOS 는 그대로 */}
          {!canShare && card && <Button variant="neutral" onClick={() => void shareLink()}>스토리 올리기</Button>}
          {!card && <Button variant="neutral" onClick={copy}>링크 복사</Button>}
        </SheetActions>
      </BottomSheet>
      {/* 시트는 transform 이 있어서 fixed 가 화면 기준이 안 돼요. 그래서 시트 밖에 둬요 */}
      {open && full && card && (
        <CaptureView
          src={card.url}
          alt={`${name}의 마일섬 스토리 이미지`}
          hint="이미지를 캡쳐하고 아무곳을 눌러 나올 수 있어요"
          onClose={() => setFull(false)}
        />
      )}
      {/* 캡처 화면에는 토스트가 찍히지 않게. 시트와 같은 이름표 테마 토스트 */}
      {open && !full && <div data-theme="plate">{toast}</div>}
    </>
  );
}
