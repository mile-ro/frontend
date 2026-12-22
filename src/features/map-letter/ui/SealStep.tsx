"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import { useMiloStage } from "./MiloStage";
import { NamePlate } from "./NamePlate";
import styles from "./SealStep.module.css";

const HOLD_MS = 650; // 이만큼 꾹 누르면 전달
const SWIPE_PX = 70; // 이만큼 위로 올리면 전달

/**
 * B6 전달 (#106). 닉네임 단계의 마일로 + 이름표 장면을 그대로 띄우고, 아래 버튼 없이 3D 봉투로 전달해요.
 * - 봉투를 꾹 누르면 빛이 차오르고(HOLD_MS), 다 차면 전달. 위로 쓸어 올려도(SWIPE_PX) 전달
 * - 키보드 · 스크린 리더는 봉투 버튼을 그냥 누르면 전달돼요(Enter · Space)
 * - 전달하면 봉투가 바로 마일로에게 날아가요. 요청(onSeal)이 성공하고 마일로가 받아 폴짝 뛰고 나면 onSent, 실패하면 봉투가 제자리로 돌아와요
 * - 한 번 전달하면 고칠 수 없고, 12/25 0시 전까지 아무도 못 열어요
 * 3D 가 없으면(WebGL 없음) 같은 자리에 CSS 봉투를 그려요
 */
export function SealStep({ nickname, onBack, onSeal, onSent, onEarlyRelease, sealing, toast }: {
  nickname: string;
  onBack: () => void; // 뒤로 → B5 편지 쓰기
  onSeal: () => Promise<void>; // 봉인 요청. 실패하면 거절돼요(안내는 부르는 쪽이)
  onSent: () => void; // 봉인 성공 + 봉투 연출이 끝났을 때
  onEarlyRelease: () => void; // 덜 누르고 손을 뗐을 때 (분석용)
  sealing: boolean; // 보내는 중 · 날아가는 중
  toast: ReactNode;
}) {
  const stage = useMiloStage();
  const [charge, setCharge] = useState(0);
  const press = useRef<{ y: number; at: number; raf: number; id: number } | null>(null);

  const stop = () => {
    if (press.current) cancelAnimationFrame(press.current.raf);
    press.current = null;
    setCharge(0);
    stage.charge(0);
  };
  useEffect(() => () => { if (press.current) cancelAnimationFrame(press.current.raf); }, []);

  const busy = useRef(false); // 빠른 두 번 누름(Enter 연타)도 한 번만
  const send = () => {
    if (sealing || busy.current) return;
    busy.current = true;
    const flight = stage.send(); // 요청과 같이 날려 보내서 기다리는 느낌이 없게
    onSeal().then(() => flight.then(onSent), () => { busy.current = false; stage.resetEnvelope(); });
  };
  const fire = () => {
    if (press.current) cancelAnimationFrame(press.current.raf);
    press.current = null;
    setCharge(0);
    send();
  };
  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (sealing || press.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const at = performance.now();
    const tick = () => {
      const p = press.current;
      if (!p) return;
      const k = Math.min((performance.now() - p.at) / HOLD_MS, 1);
      setCharge(k);
      stage.charge(k);
      if (k >= 1) return fire();
      p.raf = requestAnimationFrame(tick);
    };
    press.current = { y: e.clientY, at, raf: requestAnimationFrame(tick), id: e.pointerId };
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (p.y - e.clientY > SWIPE_PX) fire();
  };

  return (
    <ScreenLayout
      theme="stage"
      top={<TopBar onBack={() => { if (!sealing) onBack(); }} />}
      title={<ScreenTitle center sub="한 번 전달하면 고칠 수 없어요">전달할까요?</ScreenTitle>}
      cta={
        <>
          {toast}
          <button
            type="button"
            className={styles.envelope}
            data-ready={stage.ready || undefined}
            data-sealing={sealing || undefined}
            style={{ "--charge": charge } as CSSProperties}
            aria-label="봉투를 눌러 편지 전달하기"
            aria-busy={sealing || undefined}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={() => { if (press.current) { stop(); onEarlyRelease(); } }}
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()} // 꾹 누르기가 길게 누르기 메뉴로 새지 않게
            onClick={(e) => { if (e.detail === 0) send(); }} // 키보드(Enter · Space)는 바로 전달
          >
            <span className={styles.flat} aria-hidden><span className={styles.flap} /><span className={styles.wax} /></span>
            <svg className={styles.ring} viewBox="0 0 40 40" aria-hidden>
              <circle cx="20" cy="20" r="18" pathLength={1} />
            </svg>
          </button>
          <p className={styles.hint} aria-hidden>{sealing ? "마일로에게 건네는 중…" : "봉투를 꾹 누르거나 위로 올려 주세요"}</p>
        </>
      }
    >
      <NamePlate value={nickname} readOnly />
    </ScreenLayout>
  );
}
