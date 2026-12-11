import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/Icon";
import styles from "./LetterSheet.module.css";

/** 편지지 안 글자 모양. To. · 본문 · From. 은 손글씨(letter)와 함께 써요 */
export const letterText = { letter: styles.letter, to: styles.to, body: styles.body, from: styles.from };

/**
 * 편지지-v2 한 장 (Figma 3454:20945). 테두리 색은 paper(오브제 code · PHOTO) → theme.css --letter-frame-*
 * 맨 위에 오브제 그림(art)과 출발 지역(region)을 두고, 그 아래(To. · 본문 · From.)는 children 으로 받아요.
 * 쓰기(B5, features/map-letter)와 보기(C2, features/christmas-open)가 같은 모양을 써요
 */
export function LetterSheet({ paper, art, region, children }: {
  paper: string;
  art: ReactNode; // 오브제 · 스티커 그림 (꾸밈이라 대체 글은 비워요)
  region?: string | null; // 「서울 마포구」
  children: ReactNode;
}) {
  return (
    <article className={styles.paper} data-paper={paper}>
      <div className={styles.sheet}>
        <header className={styles.head}>
          <span className={styles.art} aria-hidden>{art}</span>
          {region && <p className={styles.region}><Icon name="pin" size={12} />{region}</p>}
        </header>
        {children}
      </div>
    </article>
  );
}
