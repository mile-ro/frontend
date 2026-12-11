"use client";

import { useEffect, useState } from "react";
import { useBackToClose } from "@/shared/lib/back-to-close";
import styles from "./CaptureView.module.css";

const HINT_MS = 2000;

/**
 * 캡처용 크게 보기. 스토리 카드(9:16)를 화면 가득 띄우고, 누르면 닫혀요.
 * 안드로이드 인스타 인앱은 파일 공유 · 내려받기 · 길게 눌러 저장이 모두 안 돼서(12/7 갤럭시 확인)
 * 카드를 저장하려면 화면 캡처밖에 없어요. C03-s · C06-s가 같이 써요.
 * - 안내 문구는 2초 뒤 사라져서 캡처에 안 찍혀요.
 *   애니메이션으로 숨기면 '동작 줄이기' 설정에서 바로 사라져서(globals.css) 타이머로 숨겨요
 * - 부모에 transform 이 있으면 fixed 가 화면 기준이 안 되니, 시트 밖에 두세요
 */
export function CaptureView({ src, alt, hint, onClose }: { src: string; alt: string; hint: string; onClose: () => void }) {
  const [showHint, setShowHint] = useState(true);
  useBackToClose(true, onClose);
  useEffect(() => {
    const t = setTimeout(() => setShowHint(false), HINT_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className={styles.full} role="dialog" aria-modal aria-label="캡처용 스토리 카드" onClick={onClose}>
      {/* blob 주소라 next/image 최적화를 거치지 않아요 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} />
      {showHint && <p className={styles.hint} aria-live="polite">{hint}</p>}
    </div>
  );
}
