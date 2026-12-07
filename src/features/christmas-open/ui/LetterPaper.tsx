import type { ReactNode } from "react";
import { photoStyle } from "@/entities/letter/lib/photo-layout";
import type { OpenedLetter } from "@/entities/letter/model";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { RemoteImage } from "@/shared/ui";
import styles from "./LetterPaper.module.css";

/** C06 편지지 틀 (315 · 1.5도 · 캔디 스트라이프). 여는 중 · 못 열었을 때도 이 틀 안에 보여요 */
export function PaperFrame({ children }: { children: ReactNode }) {
  return (
    <article className={styles.paper}>
      <div className={styles.stripe} aria-hidden />
      <div className={styles.inner}>{children}</div>
    </article>
  );
}

/**
 * 받은 편지 한 통 (C06 · 지도에서 다시 보기가 같이 써요)
 * onPhotoExpired: 사진 주소(5분 유효)가 깨지면 편지를 다시 열어 새 주소를 받아요
 */
export function LetterPaper({ letter, onPhotoExpired }: { letter: OpenedLetter; onPhotoExpired?: () => void }) {
  const from = letter.departureSigunguCode ? regionLabel(letter.departureSigunguCode) : "";
  return (
    <PaperFrame>
      <header className={styles.head}>
        <h1 className={styles.to}>To. {letter.recipientName}</h1>
        {from && <p className={styles.from}>{from}에서</p>}
      </header>
      <p className={styles.body}>{letter.content}</p>
      {letter.photo?.url && (
        <div className={styles.photo}>
          <RemoteImage src={letter.photo.url} alt="편지에 붙인 사진" draggable={false} style={photoStyle(letter.photo.layout)} onExpired={onPhotoExpired} />
        </div>
      )}
      <p className={styles.sender}>From. {letter.senderNickname}</p>
    </PaperFrame>
  );
}

/** 여는 중 · 못 열었을 때 (편지지 안). closed 면 다시 눌러도 안 열려서 「다시 열기」를 빼요 */
export function PaperState({ error, closed, onRetry }: { error: boolean; closed?: boolean; onRetry: () => void }) {
  return (
    <PaperFrame>
      {!error ? (
        <p className={styles.state}>편지를 여는 중이에요</p>
      ) : closed ? (
        <p className={styles.state}>열 수 없는 편지예요</p>
      ) : (
        <div className={styles.state}>
          <p>편지를 열지 못했어요</p>
          <button type="button" className={styles.retry} onClick={onRetry}>다시 열기</button>
        </div>
      )}
    </PaperFrame>
  );
}
