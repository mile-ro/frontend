"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { useMileMap } from "@/entities/christmas-map/api";
import { farthestFrom } from "@/entities/sigungu/lib/distance";
import { sidoShortLabel } from "@/entities/sigungu/lib/regions";
import { useMe } from "@/entities/user/api";
import { AllReadScreen } from "@/features/christmas-open/ui/AllReadScreen";
import { ArrivedScreen } from "@/features/christmas-open/ui/ArrivedScreen";
import { LetterViewer } from "@/features/christmas-open/ui/LetterViewer";
import { StoryShareScreen } from "@/features/christmas-open/ui/StoryShareScreen";
import { useRenewManageLink } from "@/features/manage-link/api/use-renew-manage-link";
import { ManageLinkSheet, type ManageLinkSaved } from "@/features/manage-link/ui/ManageLinkSheet";
import { RenewManageLinkDialog } from "@/features/manage-link/ui/RenewManageLinkDialog";
import { isApiError } from "@/shared/api/http";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { copyText } from "@/shared/lib/copy-text";
import { markSeen, seenKeys } from "@/shared/lib/seen-once";
import { queryKeys } from "@/shared/query/keys";
import { Button, ScreenLayout, ScreenTitle, useToast } from "@/shared/ui";

/**
 * /map/open = 12/25 0시 이후 주인 화면. 마일섬 상태로 고르고, 시트 · 토스트도 여기서 정해요.
 * - READY_TO_OPEN: C05 오픈. 편지를 다 열 때까지 계속 여기로 와서 열다 만 편지도 이어서 열어요
 *   편지 0통이면 C05 「도착한 편지가 없어요」. 한 번 보면 그 뒤로는 /map 지도로 가요
 * - OPENED: C07 다 읽은 뒤. 한 번 보면 그 뒤로는 /map 지도로 가요
 * - COLLECTING(아직 12/25 전) · CLOSED(시즌 종료, C08 은 /map 에서) · 세션 없음(C09) → /map
 * - 「스토리에 자랑하기」 → C06-s 화면. 「닫기」 는 C05 로
 * - 「편지 열기」 → C06 편지 보기. 마지막 편지에서 넘기면 마일섬을 다시 받아 C07 로, 「X」 는 C05 로
 */
export function OpenPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const milemapId = me.data?.milemapId ?? null;
  const map = useMileMap(milemapId);
  const status = map.data?.status;
  const { toast, show } = useToast();
  const recovered = useSearchParams().get("recovered") === "1";
  const recoveredShown = useRef(false);
  const [reading, setReading] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  useBackToClose(reading, () => setReading(false)); // 편지 보기(C06)에서 뒤로 = 뷰어만 닫기
  useBackToClose(shareOpen, () => setShareOpen(false));
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewedUrl, setRenewedUrl] = useState<string | null>(null); // 새로 받은 관리 링크 원본. 메모리에만 두고 시트를 닫으면 지워요
  const renewing = useRef(false); // 새로 받기를 연달아 누르면 옛 링크가 또 막혀서, ref 로 한 번만 보내요
  const renew = useRenewManageLink(milemapId ?? "");

  const noMap = me.isSuccess && !milemapId;
  useEffect(() => {
    if (noMap || status === "COLLECTING" || status === "CLOSED") router.replace("/map");
  }, [noMap, status, router]);

  const viewed = useRef(false);
  const arrivedCount = map.data?.letterCount;
  useEffect(() => {
    if (viewed.current || status !== "READY_TO_OPEN" || arrivedCount === undefined) return;
    viewed.current = true;
    track("open_view", { letter_count: arrivedCount });
  }, [status, arrivedCount]);

  useEffect(() => { // C10: 관리 링크로 열고 /map 을 거쳐 넘어왔어요. 한 번만 알리고 주소에서 지워요
    if (!recovered || !map.data || recoveredShown.current) return;
    recoveredShown.current = true;
    show("내 마일섬을 찾았어요", { done: true });
    router.replace("/map/open");
  }, [recovered, map.data, show, router]);

  // 서버에 닿지 못함 (5xx · 네트워크). 이미 받은 마일섬이 있으면 재조회가 실패해도 읽던 화면을 지키고, 알림은 뷰어가 띄워요
  if (me.error || (map.error && !map.data)) {
    const retry = () => (me.error ? me.refetch() : map.refetch());
    return (
      <ScreenLayout
        theme="sky"
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"마일섬을\n불러오지 못했어요"}</ScreenTitle>}
        cta={<Button onClick={retry}>다시 불러오기</Button>}
      />
    );
  }
  if (!map.data || !milemapId || (status !== "READY_TO_OPEN" && status !== "OPENED")) return <ScreenLayout theme="sky" />;

  const { name, letterCount, pins, ownerSigunguCode } = map.data;
  const toMap = (seen: string) => {
    markSeen(seen);
    router.replace("/map");
  };

  if (status === "OPENED") {
    const renewLink = async () => {
      if (renewing.current) return;
      renewing.current = true;
      try {
        const { manageUrl } = await renew.mutateAsync();
        setRenewOpen(false);
        setRenewedUrl(manageUrl);
      } catch (e) {
        if (isApiError(e, "NO_SESSION")) { // 쿠키가 사라졌어요 → /map 에서 C09
          setRenewOpen(false);
          void qc.invalidateQueries({ queryKey: queryKeys.me });
        } else {
          show("새로 받지 못했어요. 다시 눌러 주세요");
        }
      } finally {
        renewing.current = false;
      }
    };
    const closeRenewed = (saved?: ManageLinkSaved) => {
      setRenewedUrl(null);
      if (saved === "copied") {
        track("manage_link_copy", { method: "copy" });
        show("관리용 링크를 복사했어요", { done: true });
      }
    };
    return (
      <AllReadScreen onToMap={() => toMap(seenKeys.allRead(milemapId))} onRenew={() => setRenewOpen(true)}>
        <RenewManageLinkDialog open={renewOpen} renewing={renew.isPending} onRenew={renewLink} onClose={() => setRenewOpen(false)} />
        {renewedUrl && <ManageLinkSheet manageUrl={renewedUrl} renewed opened onSaved={closeRenewed} onClose={() => closeRenewed()} />}
        {toast}
      </AllReadScreen>
    );
  }

  const sessionLost = () => { // 쿠키가 사라졌어요 → /map 에서 관리 링크로 되찾기(C09)
    setReading(false);
    void qc.invalidateQueries({ queryKey: queryKeys.me });
  };

  if (reading) {
    const letters = pins.flatMap((p) => (p.letterId === null ? [] : [{ ...p, letterId: p.letterId }]));
    return (
      <LetterViewer
        letters={letters}
        onClose={() => setReading(false)}
        onSessionLost={sessionLost}
        onPreviewExpired={() => void qc.invalidateQueries({ queryKey: queryKeys.milemap(milemapId) })}
        onDone={async () => {
          // 다 넘겼으면 마일섬을 다시 받아 OPENED → C07 로 가요.
          // 다 받은 뒤에 닫아야 그 사이 C05(아직 READY_TO_OPEN)가 잠깐 보이지 않아요
          await qc.invalidateQueries({ queryKey: queryKeys.milemap(milemapId) }, { throwOnError: true }); // 실패하면 뷰어가 토스트를 띄워요
          track("open_all_read");
          setReading(false);
        }}
      />
    );
  }

  if (shareOpen) {
    const copyLink = async () => {
      // 스토리를 본 사람은 마일로 메인으로 와요 (Figma C06-s: ?from=story). 12/25 이후라 친구 공유 링크는 넣지 않아요
      if (await copyText(`${window.location.origin}/?from=story`)) {
        track("story_share", { method: "copy" });
        show("링크를 복사했어요", { done: true });
      }
      else show("복사하지 못했어요. 다시 눌러 주세요");
    };
    return (
      <StoryShareScreen name={name} count={letterCount} onClose={() => setShareOpen(false)} onCopyLink={copyLink}>
        {toast}
      </StoryShareScreen>
    );
  }

  const far = farthestFrom(ownerSigunguCode, pins.map((p) => p.departureSigunguCode));
  return (
    <ArrivedScreen
      count={letterCount}
      farthest={far && far.km > 0 ? { place: sidoShortLabel(far.code), km: far.km } : null}
      onOpen={() => setReading(true)}
      onShare={() => setShareOpen(true)}
      onToMap={() => toMap(seenKeys.emptyArrival(milemapId))}
    >
      {toast}
    </ArrivedScreen>
  );
}
