"use client";

import { useState, type ReactNode } from "react";
import { Icon, PixelIcon } from "@/shared/ui";
import styles from "./ElfFocus.module.css";

/** 남은 ms → 「9일 14시간」 · 「3시간 20분」 · 「12분」 */
function leftText(ms: number) {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
  if (d) return `${d}일 ${h}시간`;
  if (h) return `${h}시간 ${min}분`;
  return `${min}분`;
}

/**
 * 요정에게 다가갔을 때의 화면 (#124, 주인 C03 · 친구 C01 · 보낸 뒤 B7 같이 써요). 헤더 · 카운트다운 · 아래 버튼 대신 떠요.
 * - 위: 뒤로(섬 전체로) · 요정이 온 지역 이름 · 그 지역에서 온 편지 수
 * - 아래: 「전달할까요?」와 같은 3D 봉투(MapScene 이 그려요, 이 화면은 그 자리에 누르는 칸만 둬요). 2D 지도일 때(flat)는 CSS 봉투.
 *   봉투를 누르면 부들부들 떨고(onEnvelopeTap) 안내가 떠요: 열리기 전엔 「9일 14시간 뒤에 감자의 편지가 열려요」.
 *   친구 마일섬(visitor)에선 언제든 「편지는 ○○님만 열어볼 수 있어요」.
 *   열린 뒤 주인은 봉투를 눌러 편지를 열어요(onOpen)
 * - 남은 시간은 serverNow() 로 계산한 untilOpen 을 받아요
 */
export function ElfFocus({ region, regionCount, nickname, untilOpen, onOpen, onBack, owner, mine, visitor = false, flat = false, onEnvelopeTap, quiet = false, onStep, children }: {
  region: string;
  regionCount: number;
  nickname: string;
  untilOpen: number | null; // ms. 0 = 열렸어요 · null = 계산 전
  onOpen?: () => void; // 열 수 있을 때만 (주인 · 개봉 뒤)
  onBack: () => void;
  owner: string; // 마일섬 주인 이름
  mine?: boolean; // 보낸 사람이 나 (B7)
  visitor?: boolean; // 친구 마일섬(C01): 남은 시간 대신 「편지는 ○○님만 열어볼 수 있어요」
  flat?: boolean; // 3D 를 못 그려 2D 섬일 때: 봉투를 CSS 로 그려요
  onEnvelopeTap?: () => void; // 3D 봉투 부들부들 (MapScene shake)
  quiet?: boolean; // 편지 팝업이 떠 있는 동안: 봉투 칸 · 안내 · 화살표를 숨겨요
  onStep?: (step: -1 | 1) => void; // 「‹ ›」 이전 · 다음 요정으로 (겹쳐 있어 누르기 어려운 요정도 고를 수 있어요)
  children?: ReactNode; // 아래 봉투 대신 넣을 것 (B7 문구 등)
}) {
  const opened = untilOpen === 0;
  const [shakes, setShakes] = useState(0); // 봉투를 누른 횟수. 안내는 누른 뒤에만 보여요
  const hint = visitor ? `편지는 ${owner}님만 열어볼 수 있어요`
    : !opened
    ? untilOpen === null ? "" : `${leftText(untilOpen)} 뒤에 ${mine ? "내" : nickname + "의"} 편지가 열려요`
    : onOpen ? `봉투를 눌러 ${nickname}의 편지를 열어요` : `편지는 ${owner}만 열어볼 수 있어요`;
  const tap = () => {
    if (opened && onOpen) { onOpen(); return; }
    setShakes((n) => n + 1);
    onEnvelopeTap?.();
  };
  return (
    <div className={styles.focus}>
      <header className={styles.top}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="섬 전체 보기">
          <PixelIcon name="back" size={18} />
        </button>
        <div className={styles.titles}>
          <h2 className={styles.title}>{region}</h2>
          <p className={styles.sub}>{regionCount > 1 ? `이 동네에서 편지 ${regionCount}통이 왔어요` : "이 동네에서 편지 1통이 왔어요"}</p>
        </div>
      </header>
      {onStep && !quiet && (
        <>
          <button type="button" className={styles.arrow} data-side="prev" onClick={() => onStep(-1)} aria-label="이전 요정"><Icon name="prev" size={20} /></button>
          <button type="button" className={styles.arrow} data-side="next" onClick={() => onStep(1)} aria-label="다음 요정"><Icon name="chevron" size={20} /></button>
        </>
      )}
      <div className={styles.bottom}>
        {quiet ? null : children ?? (
          <>
            <button
              type="button" className={styles.envelope} data-opened={opened || undefined} data-flat={flat || undefined}
              onClick={tap}
              aria-label={opened && onOpen ? `${nickname}의 편지 열기` : `${nickname}의 편지`}
            >
              {flat && <span key={shakes} className={styles.flat} data-shake={shakes > 0 || undefined} aria-hidden><span className={styles.flap} /><span className={styles.wax} /></span>}
            </button>
            <p className={styles.hint} role="status">{(shakes > 0 || (opened && onOpen)) && hint ? <span>{hint}</span> : null}</p>
          </>
        )}
      </div>
    </div>
  );
}

