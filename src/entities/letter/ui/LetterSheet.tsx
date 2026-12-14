import type { ReactNode } from "react";
import styles from "./LetterSheet.module.css";

/** 편지지 안 글자 모양. To. · 본문 · From. 은 letter(도스이야기 16/28)와 함께 써요 */
export const letterText = { letter: styles.letter, to: styles.to, body: styles.body, from: styles.from, lined: styles.lined };

/**
 * 편지지 한 장 (#106). paper = 마일로 옷 code(objects.ts letterPaper). 옷마다 크리스마스 편지지가 있어요(색은 theme.css --paper-*):
 * 마일로 호랑가시 · 산타 털 장식과 벨트 · 눈사람 눈송이와 목도리 · 루돌프 뜨개와 빨간 코 · 붕어빵 비늘
 * 맨 위에 오브제 그림(art, 없으면 생략), 오른쪽 위에 출발 지역 소인(region). 그 아래(To. · 본문 · From.)는 children 으로 받아요. 글씨는 모두 도스이야기
 * 쓰기(B5, features/map-letter)와 보기(C2, features/christmas-open)가 같은 모양을 써요
 */
export function LetterSheet({ paper, art, region, children }: {
  paper: string;
  art?: ReactNode; // 오브제 · 스티커 그림 (꾸밈이라 대체 글은 비워요). 쓰기(B5)는 3D 마일로가 뒤에 있어서 안 넣어요
  region?: string | null; // 「서울 마포구」
  children: ReactNode;
}) {
  return (
    <article className={styles.paper} data-paper={paper}>
      <div className={styles.sheet}>
        <header className={styles.head}>
          {art && <span className={styles.art} aria-hidden>{art}</span>}
          {region && <p className={styles.region}><span className={styles.regionLabel}>보낸 곳</span>{region}</p>}
        </header>
        {children}
      </div>
    </article>
  );
}
