"use client";

import type { ReactNode } from "react";
import { shortLabel } from "@/entities/sigungu/lib/regions";
import { RegionPicker } from "@/entities/sigungu/ui/RegionPicker";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";

/**
 * B4 보내는 위치 (방문자)(Figma 3293:50880) · 권한 거부 · 위치 실패 때는 같은 화면에서 직접 고르기. 편지가 어디에서 출발하는지 정해요.
 * 화면만 그려요. 고른 지역 · 저장은 app/c/[mapId]/write 에서 해요(주인 화면 MapLocationStep 과 같은 RegionPicker).
 * - 지도에는 구 단위까지만 보여요. 버튼은 고른 구 이름으로 「마포구에서 보내기」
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
  return (
    <ScreenLayout
      backdrop="paper-dots"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle sub="상세 주소 없이 ‘구’ 단위까지만 표시돼요">{"어디에서\n보낼까요?"}</ScreenTitle>}
      cta={
        <>
          {toast}
          <Button aria-disabled={!code || undefined} aria-busy={saving || undefined} onClick={onNext}>{code ? `${shortLabel(code)}에서 보내기` : "다음"}</Button>
        </>
      }
    >
      <RegionPicker value={code} onChange={onCodeChange} onLocateFail={onLocateFail} />
    </ScreenLayout>
  );
}
