"use client";

import { Button, Dialog } from "@/shared/ui";
import styles from "./WelcomeOnboarding.module.css";
import { MiloFace } from "@/seasons/ui/MiloFace";

/**
 * A4 온보딩 (Figma 3293:49647). 마일섬을 처음 만든 직후, A5 관리 링크 카드 바로 앞에 한 번만 떠요.
 * 언제 띄울지는 app/map 이 정해요: 만들기 응답의 관리 링크 원본(메모리)이 있을 때만이라
 * 새로고침 · 관리 링크로 되찾기 · 다른 기기 · 쿠키 삭제 뒤에는 다시 뜰 수 없어요(저장소를 쓰지 않아요).
 * 그림은 픽셀 마일로(#124).
 */
export function WelcomeOnboarding({ onNext }: { onNext: () => void }) {
  return (
    <Dialog
      open
      onClose={onNext}
      className={styles.card}
      art={<MiloFace size={112} />}
      title={"마일로에 오신 걸\n환영해요!"}
      description={"마일섬은 나와 친구 모두 보이는 지도예요\n친구가 나에게 편지를 써 주면 이곳에 떠요"}
    >
      <Button variant="neutral" className={styles.start} onClick={onNext}>시작하기</Button>
    </Dialog>
  );
}
