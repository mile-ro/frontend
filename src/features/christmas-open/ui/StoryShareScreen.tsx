"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { canShareFile, drawArrivalCard } from "@/shared/lib/story-card";
import { Button, ScreenLayout, TopBar } from "@/shared/ui";
import styles from "./StoryShareScreen.module.css";

/**
 * C06-s 스토리에 자랑하기 (Figma v3.3 3293:51364). 「편지 N통」 카드만 넣고 편지 내용은 넣지 않아요.
 * - 카드는 <img> 로 띄워서 길게 눌러 저장이 늘 돼요 (인앱 브라우저는 다운로드가 막혀요)
 * - 「이미지 저장」: 파일 공유가 되면 공유창(사진 저장 · 인스타), 안 되면 내려받기
 * - 「링크 복사」: 복사 · 토스트는 화면(app)이 정해요
 */
export function StoryShareScreen({ name, count, onClose, onCopyLink, children }: {
  name: string;
  count: number;
  onClose: () => void;
  onCopyLink: () => void;
  children?: ReactNode; // 토스트
}) {
  const box = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<{ url: string; file: File } | null>(null);

  useEffect(() => {
    if (!box.current) return;
    let url = "";
    let gone = false;
    drawArrivalCard({ count, name, imageSrc: "/seasons/christmas/welcome-letter.png" }, box.current)
      .then((blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        setCard({ url, file: new File([blob], "milero-christmas.png", { type: "image/png" }) });
      })
      .catch(() => {}); // 못 그리면 빈 카드로 두고 「링크 복사」 · 닫기만
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setCard(null);
    };
  }, [name, count]);

  const save = () => {
    if (!card) return;
    if (canShareFile(card.file)) {
      navigator.share({ files: [card.file] }).then(() => track("story_share", { method: "story_card" })).catch(() => {}); // 공유창을 닫아도 그대로
      return;
    }
    const a = Object.assign(document.createElement("a"), { href: card.url, download: card.file.name });
    a.click();
    track("story_share", { method: "story_card" });
  };

  return (
    <ScreenLayout
      top={<TopBar right={<button type="button" onClick={onClose}>닫기</button>} />}
      title={<h1 className={styles.title}>스토리에 자랑하기</h1>}
      cta={
        <>
          <p className={styles.hint}>길게 눌러도 저장돼요</p>
          <Button onClick={save} disabled={!card}>이미지 저장</Button>
          <Button variant="text" onClick={onCopyLink}>링크 복사</Button>
        </>
      }
    >
      <div ref={box} className={styles.card}>
        {/* blob 주소라 next/image 최적화를 거치지 않아요. 길게 눌러 저장할 수 있게 <img> 그대로 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {card && <img src={card.url} alt={`편지 ${count}통, ${name}의 마일맵에 도착했어요`} />}
      </div>
      {children}
    </ScreenLayout>
  );
}
