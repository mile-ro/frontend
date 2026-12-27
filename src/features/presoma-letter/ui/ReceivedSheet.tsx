/* eslint-disable @next/next/no-img-element -- 작은 고정 그림이라 next/image 최적화가 필요 없어요 */
"use client";

import { PLACES, fullName, portraitOf, type SeatCode } from "@/entities/presoma/model";
import { BottomSheet } from "@/shared/ui";
import styles from "./ReceivedSheet.module.css";

/** 보낸 사람 닉네임 → 자리(프리소마 편지는 From. 이 그 사람 캐릭터 이름이에요). 명부에 없는 이름이면 null */
const seatByName = (name: string): SeatCode | null => PLACES.flatMap((p) => p.seats).find((s) => s.nickname === name)?.code ?? null;

/**
 * 편지가 열린 뒤 내 봉투를 누르면: 받은 편지가 모두 몇 통이고 누구에게서 왔는지 한눈에 보여요.
 * 한 사람을 누르면 그 편지부터 하나씩 읽어요(onPick). 읽다가 「목록으로」 오면 다시 이 시트예요
 */
export function ReceivedSheet({ open, letters, onPick, onClose }: {
  open: boolean;
  letters: { letterId: number; senderNickname: string }[];
  onPick: (index: number) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} label={`받은 편지 ${letters.length}통`} className={styles.sheet}>
      <div className={styles.head}>
        <h2 className={styles.title}>받은 편지 <b>{letters.length}</b>통</h2>
        <p className={styles.sub}>누르면 그 편지부터 하나씩 읽어요</p>
      </div>
      <ul className={styles.list}>
        {letters.map((l, i) => {
          const seat = seatByName(l.senderNickname);
          return (
            <li key={l.letterId}>
              <button type="button" className={styles.row} onClick={() => onPick(i)}>
                {seat ? <img src={portraitOf(seat)} width={44} height={52} alt="" className={styles.face} /> : <span className={styles.face} aria-hidden />}
                <span className={styles.name}>{seat ? fullName(seat) : l.senderNickname}</span>
                <span className={styles.open}>읽기</span>
              </button>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}
