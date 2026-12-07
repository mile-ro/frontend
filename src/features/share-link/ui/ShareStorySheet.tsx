"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { copyText } from "@/shared/lib/copy-text";
import { canShareFile, drawStoryCard } from "@/shared/lib/story-card";
import { BottomSheet, Button, LinkBox, SheetActions, SheetHead } from "@/shared/ui";
import styles from "./ShareStorySheet.module.css";

/**
 * C03-s 스토리에 올리기 (Figma v3.3 3293:50051). 스토리 카드 이미지 + 공유 링크.
 * - 카드는 <img> 로 띄워서 길게 눌러 저장이 기본 (인앱 브라우저는 다운로드가 막혀요)
 * - 파일 공유가 되는 브라우저에서만 「이미지 저장」: 공유창에서 사진 저장이나 인스타로 바로 보내요
 * - 공유 링크는 언제든 다시 복사할 수 있어요 (관리 링크와 달라요)
 */
export function ShareStorySheet({ open, name, shareUrl, onClose }: { open: boolean; name: string; shareUrl: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<{ url: string; file: File } | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);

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
    };
  }, [open, name]);

  const copy = async () => {
    const ok = await copyText(shareUrl);
    setCopied(ok);
    if (ok) track("share_link_share", { method: "copy" });
    if (ok) setTimeout(() => setCopied(null), 2000);
  };
  const saveImage = () => {
    if (card) navigator.share({ files: [card.file] }).then(() => track("share_link_share", { method: "story_card" })).catch(() => {}); // 사용자가 공유창을 닫아도 그대로
  };

  return (
    <BottomSheet open={open} onClose={onClose} label="스토리에 올리기">
      <SheetHead title="스토리에 올리기" description="이미지를 길게 눌러 저장한 뒤 링크 스티커에 붙여 넣어요" />
      <div ref={box} className={styles.preview}>
        {/* blob 주소라 next/image 최적화를 거치지 않아요. 길게 눌러 저장할 수 있게 <img> 그대로 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {card && <img src={card.url} alt={`${name}의 마일맵 스토리 이미지`} />}
      </div>
      <LinkBox kind="share" url={shareUrl} onCopy={copy} />
      {copied === false && <p className={styles.alert} role="alert">복사가 안 되는 브라우저예요. 위 링크를 길게 눌러 복사해 주세요</p>}
      <SheetActions>
        {card && canShareFile(card.file) && <Button variant="secondary" onClick={saveImage}>이미지 저장</Button>}
        <Button variant="neutral" onClick={copy}>{copied ? "링크 복사 완료" : "링크 복사"}</Button>
      </SheetActions>
    </BottomSheet>
  );
}
