"use client";

import { useEffect } from "react";
import { RegionPicker } from "@/entities/sigungu/ui/RegionPicker";
import { useKeyboard } from "@/shared/lib/keyboard";
import { Button, ScreenLayout, ScreenTitle, TopBar, useToast } from "@/shared/ui";

/**
 * A3 내 위치 등록 (주인) · A3-f 위치 실패 (Figma 3293:49483 · 3293:49563). 배경은 A2 와 같은 밤하늘. 내 동네는 만든 뒤 바꿀 수 없어요.
 * 지역을 고르기 전에는 버튼이 비활성이에요(누르면 「지역을 골라 주세요」).
 * 고른 지역은 부모(app/start)가 들고 있고, 「마일섬 만들기」를 누르면 onCreate 로 넘겨요.
 * 키보드가 올라오면 화면을 보이는 높이에 맞추고(--fit-height) 버튼은 숨겨 검색 목록에 자리를 줘요. 줄어든 화면 아래는 밤하늘 색으로 채워요
 */
export function MapLocationStep({ name, code, onCodeChange, onCreate, creating, onBack }: {
  name: string;
  code: string | null;
  onCodeChange: (code: string) => void;
  onCreate: (code: string, showError: (message: string) => void) => void;
  creating: boolean;
  onBack: () => void;
}) {
  const { toast, show } = useToast();
  const keyboard = useKeyboard();

  // iOS 는 키보드가 올라와도 화면 높이(dvh)가 그대로라, 보이는 높이를 fit 화면에 알려 줘요(Screen.module.css --fit-height)
  // 화면이 줄면 그 아래(Safari 아래 막대 · 키보드 뒤)로 밝은 페이지 바탕이 비쳐서, 그동안은 바탕도 밤하늘 끝 색으로 칠해요(data-keyboard-fit, theme.css) (#173)
  useEffect(() => {
    const root = document.documentElement;
    if (keyboard.height) root.style.setProperty("--fit-height", `${keyboard.height}px`);
    else root.style.removeProperty("--fit-height");
    root.toggleAttribute("data-keyboard-fit", Boolean(keyboard.height));
    return () => { root.style.removeProperty("--fit-height"); root.removeAttribute("data-keyboard-fit"); };
  }, [keyboard.height]);

  return (
    <ScreenLayout
      theme="sky"
      fit
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle sub="상세 주소 없이 ‘구’ 단위까지만 표시돼요">{`${name}님의\n기준 위치를 어디로 할까요?`}</ScreenTitle>}
      cta={keyboard.open ? toast : (
        <>
          {toast}
          <Button
            aria-disabled={!code || undefined}
            loading={creating}
            onClick={() => {
              if (!code) return show("지역을 골라 주세요");
              onCreate(code, (message) => show(message, { error: true }));
            }}
          >
            마일섬 만들기
          </Button>
        </>
      )}
    >
      <RegionPicker value={code} onChange={onCodeChange} onLocateFail={() => show("위치를 못 찾았어요. 직접 골라 주세요", { error: true })} />
    </ScreenLayout>
  );
}
