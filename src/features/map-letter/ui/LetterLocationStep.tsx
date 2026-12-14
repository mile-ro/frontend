"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { regionLabel, shortLabel } from "@/entities/sigungu/lib/regions";
import { RegionPicker } from "@/entities/sigungu/ui/RegionPicker";
import { useKeyboard } from "@/shared/lib/keyboard";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import { useMiloStage, type PinMood } from "./MiloStage";
import styles from "./LetterLocationStep.module.css";

/**
 * B4 보내는 위치 (#106). 편지가 어디에서 출발하는지 정해요. 서버에는 시군구 코드만 보내요(구 단위까지).
 * 마일로 머리 위에 3D 위치 핀이 떠서 입력에 맞춰 반응해요:
 * - 고르기 전: 핀이 천천히 돌며 「어디서 보낼까요?」
 * - 검색어를 치는 중: 핀이 두리번거려요(좌우로 기우뚱)
 * - 「현재 위치」: 핀이 빙글빙글 돌고 섬 위로 초록 고리가 퍼져요
 * - 지역을 고르면: 핀이 떨어져 꽂히며 금빛 고리 · 반짝이, 마일로가 폴짝. 핀 위에 「서울 마포구」
 * 화면은 내용만큼 길어요: 위쪽은 마일로 · 핀이 보이게 비우고, 아래 카드의 지역 목록이 길면 페이지째 아래로 내려 봐요. 「다음」은 늘 화면 아래에 붙어 있어요.
 * 카드는 핀 이름표보다 위에 그려서, 이름표가 목록을 가리지 않아요.
 * 휴대폰 키보드가 올라와 있는 동안만: 카드를 키보드 바로 위에 붙여요(아래부터 검색창 → 「현재 위치」 → 목록). 카드는 내용만큼만 커서 위로 제목 · 마일로가 보이고,
 * 목록이 길면 카드 안에서만 스크롤해요. 「다음」과 핀 이름표는 숨기고, 키보드를 내리면 원래 긴 화면으로 돌아와요.
 * 화면만 그려요. 고른 지역 · 저장은 app/c/[mapId]/write 에서 해요(주인 화면과 같은 RegionPicker).
 */
export function LetterLocationStep({ code, onCodeChange, onNext, onBack, onLocateFail, saving, toast }: {
  code: string | null;
  onCodeChange: (code: string) => void;
  onNext: () => void; // 지역을 골랐을 때만 불려요
  onBack: () => void;
  onLocateFail: () => void;
  saving: boolean;
  toast: ReactNode;
}) {
  const stage = useMiloStage();
  const keyboard = useKeyboard();
  // 키보드 위 자리: 보이는 영역의 아래 끝(iOS 는 키보드가 화면을 줄이지 않고 보이는 영역만 줄이고 밀어 올려요)
  const dock = keyboard.open && keyboard.bottom && keyboard.height
    ? ({ "--dock-bottom": `${keyboard.bottom - 8}px`, "--dock-max": `${Math.max(160, keyboard.height - 220)}px` } as CSSProperties)
    : undefined;
  // 키보드가 올라오면 페이지를 맨 위로: 카드는 키보드 위에 따로 붙고, 뒤로 제목 · 마일로가 보여요(목록을 내려 보던 중이어도)
  useEffect(() => {
    if (keyboard.open) window.scrollTo(0, 0);
  }, [keyboard.open]);
  const [mood, setMood] = useState<PinMood>(code ? "set" : "idle");
  useEffect(() => {
    stage.setPin(mood);
  }, [mood, stage]);
  useEffect(() => () => stage.setPin(null), [stage]);

  const tag = mood === "locating" ? "현재 위치를 찾는 중…" : mood === "search" ? "어디일까요…" : mood === "set" && code ? regionLabel(code) : "어디서 보낼까요?";
  return (
    <ScreenLayout
      theme="stage"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="상세 주소 없이 ‘구’ 단위까지만 표시돼요">어디에서 보낼까요?</ScreenTitle>}
      cta={keyboard.open ? toast : (
        <>
          {toast}
          <Button aria-disabled={!code || undefined} aria-busy={saving || undefined} onClick={onNext}>{code ? `${shortLabel(code)}에서 보내기` : "다음"}</Button>
        </>
      )}
    >
      <div className={styles.tag} data-mood={mood} data-hidden={keyboard.open || undefined} aria-live="polite">
        <span key={tag} className={styles.tagText}>{tag}</span>
      </div>
      <div className={styles.panel} data-theme="light" data-keyboard={dock ? true : undefined} style={dock}>
        <RegionPicker
          docked={Boolean(dock)}
          value={code}
          onChange={(c) => { setMood("set"); stage.dropPin(); onCodeChange(c); }}
          onLocateFail={onLocateFail}
          onQueryChange={(q) => setMood(q.trim() ? "search" : code ? "set" : "idle")}
          onLocatingChange={(on) => setMood((m) => (on ? "locating" : m === "locating" ? (code ? "set" : "idle") : m))}
        />
      </div>
    </ScreenLayout>
  );
}
