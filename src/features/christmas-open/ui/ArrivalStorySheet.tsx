"use client";

import { useEffect, useRef, useState } from "react";
import { canShareFile, drawStoryCard } from "@/shared/lib/story-card";
import { BottomSheet, Button, SheetActions, SheetHead } from "@/shared/ui";
import styles from "./OpenScreens.module.css";

/**
 * C05 「스토리에 자랑하기」: 「○통의 편지가 도착했어요」 스토리 카드. 편지 내용은 넣지 않아요.
 * - 카드는 <img> 로 띄워서 길게 눌러 저장이 기본 (인앱 브라우저는 다운로드가 막혀요)
 * - 파일 공유가 되는 브라우저에서만 「이미지 저장」
 * - 링크는 넣지 않아요. 12/25 이후에는 친구가 더 쓸 수 없어서요
 */
export function ArrivalStorySheet({ open, name, count, onClose }: { open: boolean; name: string; count: number; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<{ url: string; file: File } | null>(null);

  useEffect(() => {
    if (!open || !box.current) return;
    let url = "";
    let gone = false;
    drawStoryCard({ eyebrow: `${name}의 마일맵`, title: `${count}통의 편지가\n도착했어요`, imageSrc: "/seasons/christmas/welcome-letter.png" }, box.current)
      .then((blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        setCard({ url, file: new File([blob], "milero-christmas.png", { type: "image/png" }) });
      })
      .catch(() => {}); // 못 그리면 빈 자리로 두고 닫기만
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setCard(null);
    };
  }, [open, name, count]);

  const save = () => {
    if (card) navigator.share({ files: [card.file] }).catch(() => {}); // 공유창을 닫아도 그대로
  };

  return (
    <BottomSheet open={open} onClose={onClose} label="스토리에 자랑하기">
      <SheetHead title="스토리에 자랑하기" description="이미지를 길게 눌러 저장한 뒤 스토리에 올려요" />
      <div ref={box} className={styles.storyPreview}>
        {/* blob 주소라 next/image 최적화를 거치지 않아요. 길게 눌러 저장할 수 있게 <img> 그대로 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {card && <img src={card.url} alt={`${count}통의 편지가 도착했어요 스토리 이미지`} />}
      </div>
      <SheetActions>
        {card && canShareFile(card.file) && <Button variant="secondary" onClick={save}>이미지 저장</Button>}
        <Button variant="neutral" onClick={onClose}>닫기</Button>
      </SheetActions>
    </BottomSheet>
  );
}
