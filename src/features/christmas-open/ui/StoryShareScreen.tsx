"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { canShareFile, drawArrivalCard } from "@/shared/lib/story-card";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, CaptureView, Icon, pixelIconUrl, ScreenLayout } from "@/shared/ui";
import styles from "./StoryShareScreen.module.css";

/**
 * C1-s 친구들에게 공유하기 (Figma C: 12/25 0시 오픈). 밤하늘 위에 「편지 N통」 카드만 넣고 편지 내용은 넣지 않아요.
 * (Figma 카드 속 마일섬 그림은 아직 넣지 않았어요)
 * C03-s 스토리에 올리기와 같은 방식이에요 (features/share-link)
 * - 파일 공유가 되는 브라우저: 「인스타 스토리에 올리기」 한 번에 링크 복사 + 카드 공유창
 * - 안 되는 브라우저(안드로이드 인스타 인앱): 공유창 · 내려받기 · 길게 눌러 저장이 모두 안 돼서(12/7 갤럭시)
 *   「크게 보기」로 카드를 화면 가득 띄우고 캡처하게 해요. 열 때 링크도 복사해 둬요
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
    drawArrivalCard({ count, name, imageSrc: pixelIconUrl("envelope", box.current) }, box.current)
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

  const [full, setFull] = useState(false); // 캡처용 크게 보기
  const canShare = !!card && canShareFile(card.file);
  // 링크를 먼저 복사해 두고 카드 공유창을 연다. 스토리에 카드를 깔고 링크 스티커에 붙여 넣기만 하면 돼요
  const shareToStory = () => {
    if (!card) return;
    onCopyLink();
    navigator.share({ files: [card.file] }).then(() => track("story_share", { method: "story_card" })).catch(() => {}); // 공유창을 닫아도 그대로
  };
  const showFull = () => {
    onCopyLink();
    setFull(true);
    track("story_share", { method: "story_capture" });
  };

  return (
    <ScreenLayout
      theme="sky"
      background={<Snowfall />}
      top={
        <div className={styles.top}>
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
        </div>
      }
      title={<h1 className={styles.title}>친구들에게 공유하기</h1>}
      cta={
        <>
          {!canShare && <p className={styles.hint}>카드를 크게 띄워 캡처해 스토리에 올려요</p>}
          {canShare
            ? <Button onClick={shareToStory}>스토리에 올리기</Button>
            : <Button onClick={showFull} disabled={!card}>크게 보기</Button>}
          <Button variant="text" onClick={onCopyLink}>링크 복사</Button>
        </>
      }
    >
      <div ref={box} className={styles.card}>
        {/* blob 주소라 next/image 최적화를 거치지 않아요 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {card && <img src={card.url} alt={`편지 ${count}통, ${name}의 마일섬에 도착했어요`} />}
      </div>
      {/* 토스트는 버튼 두 줄(54 + 4 + 44) 위 12 에 띄워요. 기본(66)이면 「인스타 스토리에 올리기」를 가려요 */}
      <div className={styles.toastAt}>{children}</div>
      {full && card && (
        <CaptureView
          src={card.url}
          alt={`편지 ${count}통, ${name}의 마일섬에 도착했어요`}
          hint="링크 복사 완료 · 화면을 캡처해 주세요 · 누르면 닫혀요"
          onClose={() => setFull(false)}
        />
      )}
    </ScreenLayout>
  );
}
