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
 * 화면은 한 화면 높이(ScreenLayout fit)이고 페이지는 스크롤하지 않아요(MiloStage 가 막아요): 「다음」은 늘 아래에 있고, 지역 목록은 카드 안에서만 스크롤해요.
 * 카드는 핀 이름표보다 위에 그려서, 이름표가 목록을 가리지 않아요(이름표는 카드 뒤로 지나가요).
 * 휴대폰 키보드가 올라와 있는 동안만: 카드를 제목 밑부터 키보드 바로 위까지 띄워요(검색창 → 「현재 위치」 → 목록, 목록은 카드 안에서 스크롤).
 * 뒤 화면은 움직이지 않고 「다음」만 숨겨요(키보드에 가려서). 키보드를 내리면 그대로 돌아와요.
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
  // 키보드가 올라와 있을 때 카드 자리: 보이는 영역 위 끝 ~ 아래 끝(iOS 는 키보드가 화면을 줄이지 않고 보이는 영역만 줄이고 밀어 올려요)
  const dock = keyboard.open && keyboard.top !== null && keyboard.bottom !== null
    ? ({ "--dock-top": `${keyboard.top}px`, "--dock-bottom": `${keyboard.bottom}px` } as CSSProperties)
    : undefined;
  const [mood, setMood] = useState<PinMood>(code ? "set" : "idle");
  useEffect(() => {
    stage.setPin(mood);
  }, [mood, stage]);
  useEffect(() => () => stage.setPin(null), [stage]);

  const tag = mood === "locating" ? "현재 위치를 찾는 중…" : mood === "search" ? "어디일까요…" : mood === "set" && code ? regionLabel(code) : "어디서 보낼까요?";
  return (
    <ScreenLayout
      theme="stage"
      fit
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="상세 주소 없이 ‘구’ 단위까지만 표시돼요">어디에서 보낼까요?</ScreenTitle>}
      cta={keyboard.open ? toast : (
        <>
          {toast}
          <Button aria-disabled={!code || undefined} aria-busy={saving || undefined} onClick={onNext}>{code ? `${shortLabel(code)}에서 보내기` : "다음"}</Button>
        </>
      )}
    >
      <div className={styles.tag} data-mood={mood} aria-live="polite">
        <span key={tag} className={styles.tagText}>{tag}</span>
      </div>
      <div className={styles.panel} data-theme="light" data-keyboard={dock ? true : undefined} style={dock}>
        <RegionPicker
          chipOutside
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
