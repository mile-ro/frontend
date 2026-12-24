"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { useMileMap } from "@/entities/christmas-map/api";
import type { MileMap } from "@/entities/christmas-map/model";
import { useMe } from "@/entities/user/api";
import { MapLoading } from "@/features/christmas-map/ui/MapLoading";
import { MapScene } from "@/features/christmas-map/ui/MapScene";
import { useOpenedFace } from "@/features/christmas-open/api/use-open-letter";
import { ArrivedScreen } from "@/features/christmas-open/ui/ArrivedScreen";
import { ClosingMilo } from "@/features/christmas-open/ui/ClosingMilo";
import { LETTER_FOCUS_FRAME, LetterPopup } from "@/features/christmas-open/ui/LetterPopup";
import { useRenewManageLink } from "@/features/manage-link/api/use-renew-manage-link";
import { ManageLinkSheet, type ManageLinkSaved } from "@/features/manage-link/ui/ManageLinkSheet";
import { RenewManageLinkDialog } from "@/features/manage-link/ui/RenewManageLinkDialog";
import { ShareScreen } from "@/features/share-link/ui/ShareScreen";
import { outfitOf } from "@/seasons/christmas/objects";
import { isApiError } from "@/shared/api/http";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { markSeen, seenKeys } from "@/shared/lib/seen-once";
import { drawOpenStoryCard } from "@/shared/lib/story-card";
import { queryKeys } from "@/shared/query/keys";
import { Button, ScreenLayout, ScreenTitle, useToast } from "@/shared/ui";

/**
 * /map/open = 12/25 0시 이후 주인 화면 (#134). 마일섬 상태로 고르고, 시트 · 토스트도 여기서 정해요.
 * - READY_TO_OPEN: C05 오픈(3D 섬 + 통통 튀는 요정 + 불꽃). 편지를 다 열 때까지 계속 여기로 와요
 *   편지 0통이면 C05 「도착한 편지가 없어요」. 한 번 보면 그 뒤로는 /map 지도로 가요
 * - 「편지 열기」 → 내 섬(MapScene)에서 요정에게 차례로 다가가며 열린 편지를 보여요(LetterPopup 처음 읽기, 「1/10」).
 *   마지막 편지에서 「›」 → 섬 전체로 물러나고 마일로 마무리(ClosingMilo). 뒤로 가기 · 닫기는 C05 로
 * - OPENED: 섬 전체 + 마일로 마무리. 「내 마일섬으로」를 누르면 그 뒤로는 /map 지도로 가요
 * - 「스토리에 자랑하기」 → 편지 받기와 같은 공유 화면(ShareScreen)에 C06-s 카드(지금 섬 그림)
 * - COLLECTING(아직 12/25 전) · CLOSED(시즌 종료, C08 은 /map 에서) · 세션 없음(C09) → /map
 */
const ZOOM_OUT_MS = 1100; // 섬이 전체로 물러나는 동안 기다렸다가 마일로가 나와요
const MAX_WAIT_MS = 3000; // 섬이 이보다 늦으면 로딩 화면을 먼저 걷고 편지부터 보여 줘요(/map 과 같아요)

/**
 * 섬 화면 + 로딩 화면. 3D 섬을 만드는 동안 화면이 멈춰서, 로딩 화면을 먼저 그린 다음에 만들기 시작해요.
 * 편지 · 마일로는 로딩 화면이 걷힌 뒤에 나와요. 토스트는 잠깐 떴다 사라져서 로딩 중에도 보여요
 */
function IslandStage({ scene, toast, children }: { scene: (onReady: () => void) => ReactNode; toast: ReactNode; children: ReactNode }) {
  const [started, setStarted] = useState(false);
  const [shown, setShown] = useState(false);
  const reveal = useCallback(() => setShown(true), []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const frame = requestAnimationFrame(() => { // 다음 프레임이 그려진 뒤 = 로딩 화면이 보인 뒤
      timer = setTimeout(() => {
        setStarted(true);
        timer = setTimeout(reveal, MAX_WAIT_MS);
      });
    });
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [reveal]);
  return (
    <>
      <ScreenLayout theme="map" fit background={started && scene(reveal)}>{shown && children}{toast}</ScreenLayout>
      <MapLoading now done={shown} />
    </>
  );
}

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
  // arrived: C05 · reading: 요정 따라 편지 읽기 · closing: 다 읽고 물러나는 중 → 마일로
  const [phase, setPhase] = useState<"arrived" | "reading" | "closing">("arrived");
  const [miloShown, setMiloShown] = useState(false);
  const [readMap, setReadMap] = useState<MileMap | null>(null); // 읽는 동안 섬 데이터를 고정해요(열 때마다 섬을 다시 짓지 않게)
  const [focusPin, setFocusPin] = useState<number | null>(null);
  const [shareShot, setShareShot] = useState<string | null | undefined>(undefined); // 공유 화면에 넣을 섬 그림. undefined = 닫힘
  const snapshot = useRef<(() => string | null) | null>(null);
  useBackToClose(phase === "reading", () => { setPhase("arrived"); setFocusPin(null); }); // 읽다가 뒤로 = C05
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

  const island = readMap ?? map.data;
  const focusedPin = focusPin === null ? null : island?.pins[focusPin];
  const openedFace = useOpenedFace(focusedPin?.letterId);
  const focusFace = openedFace ?? focusedPin?.characterFaceUrl ?? null; // 열어 본 편지의 얼굴이 먼저, 아니면 섬 응답의 얼굴
  // 편지 팝업에서 넘기면 섬도 그 요정에게 다가가요
  const focusLetter = useCallback((letterId: number) => {
    const at = island?.pins.findIndex((p) => p.letterId === letterId) ?? -1;
    if (at >= 0) setFocusPin(at);
  }, [island]);
  const sessionLost = useCallback(() => { // 쿠키가 사라졌어요 → /map 에서 관리 링크로 되찾기(C09)
    setPhase("arrived");
    void qc.invalidateQueries({ queryKey: queryKeys.me });
  }, [qc]);

  // 서버에 닿지 못함 (5xx · 네트워크). 이미 받은 마일섬이 있으면 재조회가 실패해도 읽던 화면을 지켜요
  if ((me.error && !me.data?.milemapId) || (map.error && !map.data)) {
    const retry = () => (me.error && !me.data?.milemapId ? me.refetch() : map.refetch());
    return (
      <ScreenLayout
        theme="sky"
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"마일섬을\n불러오지 못했어요"}</ScreenTitle>}
        cta={<Button onClick={retry}>다시 불러오기</Button>}
      />
    );
  }
  if (!map.data || !island || !milemapId || (status !== "READY_TO_OPEN" && status !== "OPENED")) return <ScreenLayout theme="sky" />;

  const { name, letterCount, pins, shareUrl } = map.data;
  const received = island.pins.flatMap((p) => (p.letterId === null ? [] : [{ ...p, letterId: p.letterId }])); // 주인일 때만 letterId 가 와요
  const toMap = (seen: string) => {
    markSeen(seen);
    router.replace("/map");
  };

  const toLetters = () => {
    markSeen(seenKeys.allRead(milemapId)); // 끝내 못 연 편지가 있어도(READY_TO_OPEN) 모아 보기에 들어갈 수 있게
    router.push("/map/letters");
  };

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

  const startReading = () => {
    if (!received.length) return;
    setReadMap(map.data ?? null);
    setPhase("reading");
  };
  const finishReading = () => {
    setPhase("closing");
    setFocusPin(null); // 섬 전체로 물러나요
    window.setTimeout(() => setMiloShown(true), ZOOM_OUT_MS);
    track("open_all_read");
    void qc.invalidateQueries({ queryKey: queryKeys.milemap(milemapId) }); // 서버도 OPENED 로. 실패해도 다음에 열면 이어서 열어요
  };

  // 섬 화면: 편지 읽기 · 마무리 · 다 읽은 뒤(OPENED) 모두 같은 섬이에요(바뀌어도 3D 를 다시 그리지 않아요)
  if (phase !== "arrived" || status === "OPENED") {
    const reading = phase === "reading";
    return (
      <IslandStage
        scene={(onReady) => <MapScene data={island} focusPin={focusPin} focusFace={focusFace} focusFrame={reading ? LETTER_FOCUS_FRAME : undefined} onReady={onReady} />} // 요정은 편지를 넘겨서만 바뀌어요(눌러도 그대로)
        toast={toast}
      >
        {reading && (
          <LetterPopup
            letters={received}
            start={0}
            onFocus={focusLetter}
            onClose={() => window.history.back()}
            onSessionLost={sessionLost}
            onFinish={finishReading}
          />
        )}
        {/* 새로 받기 창 · 새 링크 시트가 떠 있는 동안은 숨겨요(마일로가 body 위에 떠서 창을 가려요) */}
        {(phase === "closing" ? miloShown : !reading) && (
          <ClosingMilo
            hidden={renewOpen || !!renewedUrl} onToMap={() => toMap(seenKeys.allRead(milemapId))} onToLetters={toLetters} onRenew={() => setRenewOpen(true)} />
        )}
        <RenewManageLinkDialog open={renewOpen} renewing={renew.isPending} onRenew={renewLink} onClose={() => setRenewOpen(false)} />
        {renewedUrl && <ManageLinkSheet manageUrl={renewedUrl} renewed opened onSaved={closeRenewed} onClose={() => closeRenewed()} />}
      </IslandStage>
    );
  }

  const openShare = () => setShareShot(snapshot.current?.() ?? null);
  const sharing = shareShot !== undefined;
  return (
    <ArrivedScreen
      count={letterCount}
      outfits={pins.filter((p) => p.letterId !== null).map((p) => outfitOf(p.envelopeDesign))}
      snapshot={snapshot}
      paused={sharing}
      onOpen={startReading}
      onShare={openShare}
      onToMap={() => toMap(seenKeys.emptyArrival(milemapId))}
    >
      {sharing && (
        <ShareScreen
          name={name}
          // 스토리를 본 친구는 내 마일섬을 구경하러 와요. 공유 링크가 없으면 마일로 메인으로
          shareUrl={shareUrl ?? `${window.location.origin}/?from=story`}
          onClose={() => setShareShot(undefined)}
          variant={{
            title: "친구들에게 자랑하기",
            sub: "내 마일섬에 찾아온 요정들을 보여 줘요",
            alt: `메리 크리스마스! ${letterCount}명의 요정이 ${name}의 마일섬에 찾아왔어요`,
            kakao: {
              title: `${name}의 마일섬에 요정 ${letterCount}명이 편지를 들고 찾아왔어요 🎄`,
              description: "구경하러 와 주세요",
              button: "섬 구경하러 가기",
            },
            draw: (el) => drawOpenStoryCard({ count: letterCount, name, island: shareShot }, el),
            event: "story_share",
          }}
        />
      )}
      {toast}
    </ArrivedScreen>
  );
}
