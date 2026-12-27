"use client";

import { useSiteHost } from "@/shared/lib/site-host";
import styles from "./StoryHowTo.module.css";

const Link = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  </svg>
);
const Sticker = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <path d="M20 12V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h5l8-8z" /><path d="M12 20v-5a3 3 0 0 1 3-3h5" /><path d="M9 10h.01M14 10h.01" />
  </svg>
);

/**
 * 인스타 스토리에 링크 스티커 붙이는 법을 글 대신 짧은 반복 동작으로 보여 줘요 (#128).
 * 카드가 깔린 스토리 편집 화면에서 손가락이 스티커 → 「링크」 → 붙여넣기를 누르고, 생긴 링크 스티커를 카드가 가리키는 자리에 끌어다 놓아요(8초 반복).
 * spot: 12/25 「스토리에 자랑하기」 카드는 아래 점선 칸(dashed), 편지 받기 카드는 가운데 「링크」 글자(link)
 * 인스타 화면을 그대로 옮기지 않고 단순한 도형으로만 그려요. 동작 줄이기면 멈춘 채 마지막 모습(스티커가 칸 위)과 설명 세 줄을 보여 줘요
 */
export function StoryHowTo({ card, spot = "dashed" }: { card: string | null; spot?: "dashed" | "link" }) {
  const siteHost = useSiteHost();
  const place = spot === "link" ? "카드의 「링크」 글자 위에 놓기" : "점선 칸 위에 놓기";
  return (
    <div className={styles.wrap} data-spot={spot} aria-label={`스토리에 카드를 올리고, 스티커에서 링크를 골라 붙여넣은 뒤, ${spot === "link" ? "카드의 「링크」 글자" : "점선 칸"} 위에 놓아요`}>
      <div className={styles.phone} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- blob 주소 */}
        {card && <img src={card} alt="" />}
        <div className={styles.tools}>
          <i>Aa</i>
          <i className={styles.stickerIcon}><Sticker /></i>
          <i>♪</i>
        </div>
        <div className={styles.tray}>
          <span /><span className={styles.linkChip}><Link />링크</span><span />
          <span /><span /><span />
        </div>
        <div className={styles.input}>
          <span className={styles.paste}>붙여넣기</span>
          <span className={styles.url}>{siteHost}/c/…</span>
        </div>
        <div className={styles.sticker}><Link /><span className={styles.stickerText}>{siteHost.toUpperCase()}</span></div>
        <i className={styles.finger} />
      </div>
      <ol className={styles.captions}>
        <li>스티커에서 「링크」</li>
        <li>복사한 링크 붙여넣기</li>
        <li>{place}</li>
      </ol>
    </div>
  );
}
