"use client";

import { MonoMapBackdrop } from "@/entities/christmas-map/ui/MonoMapBackdrop";
import { RegionPicker } from "@/entities/sigungu/ui/RegionPicker";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { Button, ScreenLayout, ScreenTitle, TopBar, useToast } from "@/shared/ui";

/**
 * A07 내 위치 등록 (주인) · A07-f 위치 실패. 내 동네는 만든 뒤 바꿀 수 없어요.
 * 고른 지역은 부모(app/start)가 들고 있고, 「마일맵 만들기」를 누르면 onCreate 로 넘겨요.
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

  return (
    <ScreenLayout
      background={<MonoMapBackdrop />}
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle sub={"상세 주소 없이 ‘구’ 단위까지만 표시돼요\n만든 뒤에는 바꿀 수 없어요"}>{`${name}님의\n기준 위치를 정해주세요`}</ScreenTitle>}
      cta={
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
            {code ? `${regionLabel(code)}에서 마일맵 만들기` : "마일맵 만들기"}
          </Button>
        </>
      }
    >
      <RegionPicker value={code} onChange={onCodeChange} onLocateFail={() => show("위치를 못 찾았어요. 직접 골라 주세요", { error: true })} />
    </ScreenLayout>
  );
}
