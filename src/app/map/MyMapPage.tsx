"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useMileMap } from "@/entities/christmas-map/api";
import { formatCountdown, useUntilOpen } from "@/entities/christmas-map/lib/countdown";
import { MapCanvas } from "@/entities/christmas-map/ui/MapCanvas";
import { useMe } from "@/entities/user/api";
import { MyMapScreen } from "@/features/christmas-map/ui/MyMapScreen";
import { WelcomeDialog, WelcomeLetter } from "@/features/christmas-map/ui/Welcome";
import { ManageLinkSheet, type ManageLinkSaved } from "@/features/manage-link/ui/ManageLinkSheet";
import { copyText } from "@/shared/lib/copy-text";
import { queryKeys } from "@/shared/query/keys";
import { Button, ScreenLayout, ScreenTitle, useToast } from "@/shared/ui";

/**
 * /map = 내 마일맵(주인). 화면 고르기와 시트 · 토스트를 여기서 정해요.
 * - status: COLLECTING → C03 지도 · 카운트다운 / READY_TO_OPEN · OPENED → /map/open (C05) / CLOSED → 카운트다운 없이 지도 (C08 은 따로)
 * - ?new=1: 만들기 응답의 관리 링크 원본(메모리)이 있으면 C00 시트, 복사하면 C00-b 토스트
 *   원본이 없으면(새로고침 등) 시트 없이 /map 으로. 원본은 시트를 닫으면 메모리에서도 지워요
 * - 편지 0통: 마일맵 위치에 편지를 띄우고, 누르면 시작하기 팝업
 * - 「편지 받기」: 지금은 공유 링크 복사. 스토리 이미지 시트(C03-s)는 다음 PR
 */
export function MyMapPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const isNew = useSearchParams().get("new") === "1";
  const [manageUrl, setManageUrl] = useState(() => qc.getQueryData<string>(queryKeys.pendingManageLink) ?? null);
  const { toast, show } = useToast("night");
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const me = useMe();
  const map = useMileMap(me.data?.milemapId ?? null);
  const untilOpen = useUntilOpen();
  const status = map.data?.status;

  useEffect(() => {
    if (isNew && !manageUrl) router.replace("/map");
  }, [isNew, manageUrl, router]);
  useEffect(() => {
    if (status === "READY_TO_OPEN" || status === "OPENED") router.replace("/map/open");
  }, [status, router]);

  const closeSheet = (saved?: ManageLinkSaved) => {
    qc.removeQueries({ queryKey: queryKeys.pendingManageLink });
    setManageUrl(null);
    router.replace("/map"); // 새로고침해도 시트가 다시 안 뜨게 ?new=1 을 지워요
    if (saved === "copied") show("관리 링크 복사 완료", { done: true });
  };

  // TODO(C09): 세션이 없거나 마일맵이 없는 사람. 관리 링크로 여는 화면은 따로 만들어요
  if (me.isSuccess && !me.data?.milemapId) {
    return <ScreenLayout theme="map" title={<ScreenTitle sub="관리 링크로 열어 주세요">{"내 마일맵을\n찾지 못했어요"}</ScreenTitle>} />;
  }
  if (me.error || map.error) { // 서버에 닿지 못함 (5xx · 네트워크). 401 은 useMe 가 null 로 바꿔 줘요
    const retry = () => (me.error ? me.refetch() : map.refetch());
    return (
      <ScreenLayout
        theme="map"
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"마일맵을\n불러오지 못했어요"}</ScreenTitle>}
        cta={<Button onClick={retry}>다시 불러오기</Button>}
      />
    );
  }
  if (!map.data || status === "READY_TO_OPEN" || status === "OPENED") return <ScreenLayout theme="map" />;

  const { name, letterCount, pins, ownerSigunguCode, shareUrl } = map.data;
  const onShare = async () => {
    if (!shareUrl) return;
    const ok = await copyText(shareUrl);
    show(ok ? "공유 링크 복사 완료" : "복사하지 못했어요. 잠시 뒤 다시 눌러 주세요", { done: ok });
  };

  return (
    <MyMapScreen
      name={name}
      letterCount={letterCount}
      countdown={status === "COLLECTING" && untilOpen ? formatCountdown(untilOpen) : null}
      map={
        <MapCanvas
          pins={pins}
          homeCode={ownerSigunguCode}
          homeMarker={letterCount === 0 ? <WelcomeLetter onOpen={() => setWelcomeOpen(true)} /> : undefined}
        />
      }
      onShare={onShare}
    >
      {isNew && manageUrl && <ManageLinkSheet manageUrl={manageUrl} onSaved={closeSheet} onClose={() => closeSheet()} />}
      <WelcomeDialog open={welcomeOpen} onClose={() => setWelcomeOpen(false)} />
      {toast}
    </MyMapScreen>
  );
}
