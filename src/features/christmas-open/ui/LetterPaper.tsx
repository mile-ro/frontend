"use client";

import { type ReactNode, useState } from "react";
import { photoStyle } from "@/entities/letter/lib/photo-layout";
import type { MapPin } from "@/entities/christmas-map/model";
import type { OpenedLetter } from "@/entities/letter/model";
import { LetterSheet, letterText } from "@/entities/letter/ui/LetterSheet";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { letterPaper } from "@/seasons/christmas/objects";
import { RemoteImage } from "@/shared/ui";
import styles from "./LetterPaper.module.css";

/** C2 편지지 틀. 여는 중 · 못 열었을 때는 기본 마일로 편지지에 상태만 보여요. 위 가운데 그림은 없어요(#124: 기본 편지지가 끝) */
export function PaperFrame({ paper = "MILO_ELF", region, children }: { paper?: string; region?: string | null; children: ReactNode }) {
  return (
    <div className={styles.frame}>
      <LetterSheet paper={paper} region={region}>
        {children}
      </LetterSheet>
    </div>
  );
}

/**
 * 받은 편지 한 통 (C2 편지 보기 · 지도에서 다시 보기가 같이 써요). 쓴 사람이 고른 오브제의 편지지(편지지-v2)로 보여요.
 * 출발 지역 → To. → 본문 → 사진(있을 때만) → From. 모두 갈무리
 * onPhotoExpired: 사진 · 스티커 주소(5분 유효)가 깨지면 편지를 다시 열어 새 주소를 받아요.
 * 새 주소가 오기 전이나 계속 실패하면 깨진 그림 대신 안내 글자를 보여요
 */
export function LetterPaper({ letter, onPhotoExpired, noRegion = false }: { letter: OpenedLetter; onPhotoExpired?: () => void; noRegion?: boolean /* 보낸 곳 도장 빼기(프리소마: 모두 행사장이라) */ }) {
  const region = letter.departureSigunguCode && !noRegion ? regionLabel(letter.departureSigunguCode) : null;
  const [broken, setBroken] = useState<string | null>(null); // 못 불러온 사진 주소. 새 주소가 오면 다시 불러 봐요
  return (
    <PaperFrame
      paper={letterPaper(letter.envelopeDesign)}
      region={region}
    >
      <h1 className={`${letterText.letter} ${letterText.to}`}>To. {letter.recipientName}</h1>
      <p className={`${letterText.letter} ${letterText.body} ${styles.body}`}>{letter.content}</p>
      {letter.photo?.url && (
        <div className={styles.photo}>
          {broken === letter.photo.url ? (
            <p className={`${letterText.letter} ${styles.photoFailed}`}>사진을 불러오지 못했어요</p>
          ) : (
            <RemoteImage src={letter.photo.url} alt="편지에 붙인 사진" draggable={false} style={photoStyle(letter.photo.layout)} onError={() => setBroken(letter.photo?.url ?? null)} onExpired={onPhotoExpired} />
          )}
        </div>
      )}
      <p className={`${letterText.letter} ${letterText.from}`}>From. {letter.senderNickname}</p>
    </PaperFrame>
  );
}

/** 열기 전에도 아는 것 (섬 요정): 옷(편지지) · 출발 지역 · 닉네임. 본문 · 사진은 열어야 와요 */
export type LetterPreview = Pick<MapPin, "envelopeDesign" | "departureSigunguCode" | "senderNickname">;

/**
 * 여는 중 · 못 열었을 때 (편지지 안). closed 면 다시 눌러도 안 열려서 「다시 열기」를 빼요.
 * preview(핀 정보)가 있으면 그 편지의 편지지 · 지역 · From. 을 먼저 그려서, 본문 자리만 기다려요
 */
export function PaperState({ error, closed, onRetry, preview, noRegion = false }: { error: boolean; closed?: boolean; onRetry: () => void; preview?: LetterPreview; noRegion?: boolean }) {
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
      paper={letterPaper(preview.envelopeDesign)}
      region={preview.departureSigunguCode && !noRegion ? regionLabel(preview.departureSigunguCode) : null}
    >
      {message}
      <p className={`${letterText.letter} ${letterText.from}`}>From. {preview.senderNickname}</p>
    </PaperFrame>
  );
}
