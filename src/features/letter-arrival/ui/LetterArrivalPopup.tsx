"use client";

import { regionLabel } from "@/entities/sigungu/lib/regions";
import { DEFAULT_ART, envelopeArt } from "@/seasons/christmas/objects";
import { Button, Dialog, RemoteImage } from "@/shared/ui";
import { subjectJosa, type Arrival } from "../lib/arrival";
import styles from "./LetterArrivalPopup.module.css";

/**
 * A8 편지 도착 팝업 (Figma 3452:19590). 내 마일섬에 들어왔을 때 안 본 편지가 있으면 떠요.
 * - 1통: 「방금 산타 3이 편지를 두고갔어요!」 + 보낸 지역
 * - 여러 사람: 「산타 3 외 2명이 편지를 두고갔어요!」 + 「지금 섬에서 확인해보세요」
 * 언제 띄우고 무엇을 본 것으로 남길지는 app/map 과 lib/arrival 이 정해요.
 */
export function LetterArrivalPopup({ arrival, onClose, onExpired }: { arrival: Arrival; onClose: () => void; onExpired?: () => void }) {
  const { first, others } = arrival;
  const nick = first.senderNickname;
  const single = others === 0;
  const from = first.departureSigunguCode ? regionLabel(first.departureSigunguCode) : null;
  return (
    <Dialog
      open
      onClose={onClose}
      art={<RemoteImage className={styles.art} src={envelopeArt(first.envelopeDesign, first.envelopeImageUrl)} fallback={DEFAULT_ART} alt="" onExpired={onExpired} />}
      title={single ? `방금 ${nick}${subjectJosa(nick)}\n편지를 두고갔어요!` : `${nick} 외 ${others}명이\n편지를 두고갔어요!`}
      description={single ? (from ? `${from}에서 보냄` : undefined) : "지금 섬에서 확인해보세요"}
    >
      <Button variant="neutral" onClick={onClose}>마일섬에서 보기</Button>
    </Dialog>
  );
}
