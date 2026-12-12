import { type ReactNode, useEffect } from "react";
import { photoStyle } from "@/entities/letter/lib/photo-layout";
import type { MapPin } from "@/entities/christmas-map/model";
import type { OpenedLetter } from "@/entities/letter/model";
import { LetterSheet, letterText } from "@/entities/letter/ui/LetterSheet";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { DEFAULT_ART, envelopeArt, letterPaper } from "@/seasons/christmas/objects";
import { RemoteImage } from "@/shared/ui";
import styles from "./LetterPaper.module.css";

/** C2 편지지 틀 (편지지-v2). 여는 중 · 못 열었을 때는 기본 봉투 편지지에 상태만 보여요 */
export function PaperFrame({ paper = "ENVELOPE", art, region, children }: { paper?: string; art?: ReactNode; region?: string | null; children: ReactNode }) {
  return (
    <div className={styles.frame}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <LetterSheet paper={paper} region={region} art={art ?? <img src={envelopeArt(null, null)} alt="" draggable={false} />}>
        {children}
      </LetterSheet>
    </div>
  );
}

/**
 * 받은 편지 한 통 (C2 편지 보기 · 지도에서 다시 보기가 같이 써요). 쓴 사람이 고른 오브제의 편지지(편지지-v2)로 보여요.
 * 오브제 그림 → 출발 지역 → To. → 본문 → 사진(있을 때만) → From. 모두 손글씨
 * onPhotoExpired: 사진 · 스티커 주소(5분 유효)가 깨지면 편지를 다시 열어 새 주소를 받아요
 */
export function LetterPaper({ letter, onPhotoExpired }: { letter: OpenedLetter; onPhotoExpired?: () => void }) {
  const region = letter.departureSigunguCode ? regionLabel(letter.departureSigunguCode) : null;
  return (
    <PaperFrame
      paper={letterPaper(letter.envelopeDesign, letter.envelopeImageUrl)}
      region={region}
      art={<RemoteImage src={envelopeArt(letter.envelopeDesign, letter.envelopeImageUrl)} fallback={DEFAULT_ART} alt="" draggable={false} onExpired={onPhotoExpired} />}
    >
      <h1 className={`${letterText.letter} ${letterText.to}`}>To. {letter.recipientName}</h1>
      <p className={`${letterText.letter} ${letterText.body} ${styles.body}`}>{letter.content}</p>
      {letter.photo?.url && (
        <div className={styles.photo}>
          <RemoteImage src={letter.photo.url} alt="편지에 붙인 사진" draggable={false} style={photoStyle(letter.photo.layout)} onExpired={onPhotoExpired} />
        </div>
      )}
      <p className={`${letterText.letter} ${letterText.from}`}>From. {letter.senderNickname}</p>
    </PaperFrame>
  );
}

/** 열기 전에도 아는 것 (지도 핀): 오브제 · 스티커 · 출발 지역 · 닉네임. 본문 · 사진은 열어야 와요 */
export type LetterPreview = Pick<MapPin, "envelopeDesign" | "envelopeImageUrl" | "departureSigunguCode" | "senderNickname">;

/**
 * 여는 중 · 못 열었을 때 (편지지 안). closed 면 다시 눌러도 안 열려서 「다시 열기」를 빼요.
 * preview(핀 정보)가 있으면 그 편지의 편지지 · 그림 · 지역 · From. 을 먼저 그려서, 본문 자리만 기다려요
 */
export function PaperState({ error, closed, onRetry, preview, onPreviewExpired }: {
  error: boolean; closed?: boolean; onRetry: () => void; preview?: LetterPreview;
  onPreviewExpired?: () => void; // 핀의 스티커 주소(5분 유효)가 깨지면 마일섬을 다시 받아 새 주소로
}) {
  const message = !error ? (
    <p className={`${letterText.letter} ${styles.state}`}>편지를 여는 중이에요</p>
  ) : closed ? (
    <p className={`${letterText.letter} ${styles.state}`}>열 수 없는 편지예요</p>
  ) : (
    <div className={styles.state}>
      <p className={letterText.letter}>편지를 열지 못했어요</p>
      <button type="button" className={styles.retry} onClick={onRetry}>다시 열기</button>
    </div>
  );
  if (!preview) return <PaperFrame>{message}</PaperFrame>;
  return (
    <PaperFrame
      paper={letterPaper(preview.envelopeDesign, preview.envelopeImageUrl)}
      region={preview.departureSigunguCode ? regionLabel(preview.departureSigunguCode) : null}
      art={<RemoteImage src={envelopeArt(preview.envelopeDesign, preview.envelopeImageUrl)} fallback={DEFAULT_ART} alt="" draggable={false} onExpired={onPreviewExpired} />}
    >
      {message}
      <p className={`${letterText.letter} ${letterText.from}`}>From. {preview.senderNickname}</p>
    </PaperFrame>
  );
}

/**
 * 앞 · 뒤 편지의 오브제 그림(스티커)을 미리 받아 둬요. 넘기자마자 편지지가 바로 보이게요.
 * 본문은 미리 열지 않아요(여는 순간 서버가 읽음으로 쳐요). 맨 끝에서 돌아가는 목록이면 wrap
 */
export function usePreloadNeighbors(letters: LetterPreview[], index: number, wrap = false) {
  const n = letters.length;
  const at = (i: number) => (wrap ? letters[(i + n) % n] : letters[i]);
  const urls = [at(index + 1), at(index - 1)].flatMap((l) => (l ? [envelopeArt(l.envelopeDesign, l.envelopeImageUrl)] : [])).join("\n");
  useEffect(() => {
    for (const src of urls ? urls.split("\n") : []) new Image().src = src;
  }, [urls]);
}
