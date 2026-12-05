"use client";

import Image from "next/image";
import { Button, Dialog } from "@/shared/ui";
import styles from "./Welcome.module.css";

/**
 * 편지가 아직 0통일 때 내 마일맵 위치에 띄우는 편지. 지도에 처음 나타날 때 톡 튀어나와요(pop).
 * 누르면 시작하기 팝업을 열어요. 언제 숨길지는 app/map 에서 정해요
 */
export function WelcomeLetter({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className={styles.letter} onClick={onOpen} aria-label="마일맵 시작하기 안내 열기">
      <Image src="/seasons/christmas/welcome-letter.png" alt="" width={48} height={33} priority />
    </button>
  );
}

/** 시작하기 팝업: 이 지도가 무엇인지와 편지를 받는 방법. 「시작하기」를 누르면 onStart (스토리에 올리기로) */
export function WelcomeDialog({ open, onClose, onStart }: { open: boolean; onClose: () => void; onStart: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="마일로에 오신 걸 환영해요!"
      description={"여기는 나와 친구에게 모두 보이는 지도예요.\n스토리에 올려 친구가 나에게 편지를 써 주면\n이 지도에 편지가 떠요."}
    >
      <Button variant="neutral" className={styles.start} onClick={onStart}>시작하기</Button>
    </Dialog>
  );
}
