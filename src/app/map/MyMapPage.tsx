"use client";

import Script from "next/script";
import { useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { CHRISTMAS_BGM } from "@/seasons/christmas/bgm";
import { useBgm } from "@/shared/lib/bgm";
import { useMileMap } from "@/entities/christmas-map/api";
import { formatCountdown, OPENS_AT, useRefetchAtOpen, useUntilOpen } from "@/entities/christmas-map/lib/countdown";
import { openCountOf } from "@/entities/christmas-map/milestones";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { useMe } from "@/entities/user/api";
import { ElfFocus } from "@/features/christmas-map/ui/ElfFocus";
import { MapLoading } from "@/features/christmas-map/ui/MapLoading";
import { MyMapScreen } from "@/features/christmas-map/ui/MyMapScreen";
import { useOpenedFace } from "@/features/christmas-open/api/use-open-letter";
import { LETTER_REVIEW_FRAME, LetterPopup } from "@/features/christmas-open/ui/LetterPopup";
import { MyMenuSheet } from "@/features/christmas-map/ui/MyMenuSheet";
import { SeasonEndDialog } from "@/features/christmas-map/ui/SeasonEndDialog";
import { findArrival, markArrivalSeen } from "@/features/letter-arrival/lib/arrival";
import { LetterArrivalPopup } from "@/features/letter-arrival/ui/LetterArrivalPopup";
import { MiloTour } from "@/features/onboarding/ui/MiloTour";
import { withSource } from "@/features/share-link/lib/with-source";
import { ShareScreen } from "@/features/share-link/ui/ShareScreen";
import { KAKAO_SDK_SRC, kakaoEnabled, sendToKakao } from "@/shared/lib/kakao";
import { isUnusableLink, useOpenWithToken } from "@/features/manage-link/api/use-open-with-token";
import { useRenewManageLink } from "@/features/manage-link/api/use-renew-manage-link";
import { ManageLinkEntry } from "@/features/manage-link/ui/ManageLinkEntry";
import { ManageLinkSheet, type ManageLinkSaved } from "@/features/manage-link/ui/ManageLinkSheet";
import { RenewManageLinkDialog } from "@/features/manage-link/ui/RenewManageLinkDialog";
import { isApiError } from "@/shared/api/http";
import { afterOverlayClose, useBackToClose } from "@/shared/lib/back-to-close";
import { copyText } from "@/shared/lib/copy-text";
import { serverNow } from "@/shared/lib/server-clock";
import { hasSeen, markSeen, seenKeys } from "@/shared/lib/seen-once";
import { queryKeys } from "@/shared/query/keys";
import { Button, ScreenLayout, ScreenTitle, useToast } from "@/shared/ui";
import { stepElf } from "@/entities/christmas-map/island-shape";

// three.js · 시군구 다각형(약 1.8MB)이 첫 청크에 안 들어가게 3D 지도는 나눠서 불러온다 (서버에서는 그리지 않음)
const loadMapScene = () => import("@/features/christmas-map/ui/MapScene");
const MapScene = dynamic(() => loadMapScene().then((m) => m.MapScene), { ssr: false });
const MAX_WAIT_MS = 3000; // 마일섬 정보를 받고도 섬이 이보다 늦으면 로딩 화면을 먼저 걷어요(헤더 · 버튼부터 쓰게). 섬은 다 되면 떠올라요
const PREFETCH_WINDOW_MS = 4 * 60_000; // 오픈 전 이만큼 남았을 때부터 개봉 화면을 미리 받아요. 미리 받은 화면은 5분이 지나면 다시 받아서 그보다 짧게 둬요
const PREFETCH_MARGIN_MS = 5000; // 0시 직전에는 새로 시작하지 않게 남겨 두는 시간

/**
 * /map = 내 마일섬(주인). 화면 고르기와 시트 · 토스트를 여기서 정해요.
 * - status: COLLECTING → C03 지도 · 카운트다운 / READY_TO_OPEN · OPENED → /map/open (C05 · C07) / CLOSED → 카운트다운 없이 지도 + C08 팝업 한 번
 *   /map/open 에서 한 번 본 C05 0통 · C07 은 다시 보내지 않고 지도를 보여요 (shared/lib/seen-once)
 * - ?new=1: 만들기 응답의 관리 링크 원본(메모리)이 있으면 A4 온보딩 → 「시작하기」 → A5 관리 링크 카드, 복사하면 A5-c 토스트
 *   A4 는 이 원본이 있을 때만 떠요. 원본은 메모리에만 있어서 새로고침 · 관리 링크로 되찾기(?recovered=1) · 다른 기기 · 쿠키 삭제 뒤에는
 *   다시 뜰 수 없어요. 그래서 따로 「봤음」 기록을 남기지 않아요
 *   원본이 없으면(새로고침 등) 카드 없이 /map 으로 가고 「관리 링크를 새로 받아 두세요」 토스트. 원본은 카드를 닫으면 메모리에서도 지워요
 * - A8: 모으는 중(COLLECTING)에 안 본 편지가 있으면 도착 팝업. 다른 카드 · 시트가 없을 때만 띄우고, 닫으면 지금 편지를 본 것으로 남겨요
 * - 「편지 받기」: 친구들에게 편지 받기 화면(C03-s, features/share-link). 인스타 스토리 · 카톡 채팅방
 * - 유저 아이콘 → 메뉴(A6-m): 공유 링크 복사 · 관리 링크 새로 받기 → 확인(A7) → 새 링크는 A5 카드(renewed)로 · 문의하기(인스타그램 DM)
 * - 요정을 누르면 다가가서(ElfFocus) 지역 · 남은 시간을 보여요. 개봉 뒤(OPENED · CLOSED)엔 봉투를 눌러 그 편지를 섬 위 팝업으로 봐요
 * - 마일스톤을 누르면 마일스톤 장식(랜드마크 배치)
 * - 섬이 그려질 때까지 로딩 화면(MapLoading)으로 덮어요. 안내 · 도착 팝업 · 토스트는 걷힌 뒤에 떠요. /map/open 으로 갈 때는 로딩 화면 없이 넘어가요
 * - 세션 · 마일섬이 없거나 isOwner=false(쿠키를 잃은 주인)면 C09 붙여넣기 화면. 열면 /map?recovered=1 → C10 토스트 「내 마일섬을 찾았어요」
 */
export function MyMapPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const isNew = params.get("new") === "1";
  const recovered = params.get("recovered") === "1";
  const [manageUrl, setManageUrl] = useState(() => qc.getQueryData<string>(queryKeys.pendingManageLink) ?? null);
  const { toast, show } = useToast();
  const [arrivalClosed, setArrivalClosed] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rereadStart, setRereadStart] = useState<number | null>(null); // 지도에서 다시 볼 편지 (받은 편지 목록에서 몇 번째부터)
  const [focusPin, setFocusPin] = useState<number | null>(null);
  const [flat, setFlat] = useState(false); // 3D 를 못 그려 2D 섬일 때
  const [shake, setShake] = useState(0); // 봉투를 누를 때마다 3D 봉투가 부들부들 // 다가가 있는 요정(핀 번호)
  const [renewOpen, setRenewOpen] = useState(false);
  const [decorating, setDecorating] = useState(false); // 마일스톤 장식이 열려 있어요 → 헤더 · 「편지 받기」 숨김
  useBackToClose(rereadStart !== null, () => setRereadStart(null)); // 섬 위 편지 팝업
  useBackToClose(focusPin !== null && rereadStart === null, () => setFocusPin(null)); // 요정 포커스 → 섬 전체
  const [renewedUrl, setRenewedUrl] = useState<string | null>(null); // 새로 받은 관리 링크 원본. 메모리에만 두고 시트를 닫으면 지워요
  const renewing = useRef(false); // 새로 받기를 연달아 누르면 옛 링크가 또 막혀서, ref 로 한 번만 보내요
  const recoveredShown = useRef(false);
  const me = useMe();
  const open = useOpenWithToken();
  const renew = useRenewManageLink(me.data?.milemapId ?? "");
  const map = useMileMap(me.data?.milemapId ?? null);
  const focusedPin = focusPin === null ? null : map.data?.pins[focusPin];
  const openedFace = useOpenedFace(focusedPin?.letterId);
  const focusFace = openedFace ?? focusedPin?.characterFaceUrl ?? null; // 열어 본 편지의 얼굴이 먼저, 아니면 섬 응답의 얼굴
  const untilOpen = useUntilOpen();
  const status = map.data?.status;
  const milemapId = map.data?.milemapId ?? "";
  useRefetchAtOpen(me.data?.milemapId ?? null, status, untilOpen);
  const [seasonEndClosed, setSeasonEndClosed] = useState(false);
  // 12/25 이후 /map/open 으로 보낼지. 편지가 있으면 다 열 때까지 C05, 0통 · 다 읽음은 한 번 본 뒤로는 지도
  const toOpen = Boolean(map.data?.isOwner) && (
    status === "READY_TO_OPEN" ? (map.data!.letterCount > 0 || !hasSeen(seenKeys.emptyArrival(milemapId)))
      : status === "OPENED" ? !hasSeen(seenKeys.allRead(milemapId)) : false
  );
  // 섬이 그려질 때까지 로딩 화면으로 덮었다가 한 번에 보여요. 3D 코드는 마일섬 정보를 기다리지 않고 같이 받아요
  const [mapReady, setMapReady] = useState(false);
  const [late, setLate] = useState(false);
  const hasIsland = Boolean(map.data?.isOwner) && !toOpen;
  const shown = hasIsland && (mapReady || late); // 로딩 화면이 걷혔어요
  useEffect(() => { void loadMapScene().catch(() => {}); }, []); // 실패하면 MapScene 이 그려질 때 다시 받아요
  useEffect(() => {
    if (!hasIsland) return;
    const timer = setTimeout(() => setLate(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [hasIsland]);
  // 0시에 다 같이 받지 않게, 카운트다운 중에 사람마다 다른 시각에 개봉 화면을 미리 받아 둬요. 실패해도 0시에 넘어갈 때 다시 받아요
  const openSoon = Boolean(map.data?.isOwner) && status === "COLLECTING" && untilOpen !== null && untilOpen <= PREFETCH_WINDOW_MS;
  useEffect(() => {
    if (!openSoon) return;
    const spread = Math.max(0, OPENS_AT - serverNow() - PREFETCH_MARGIN_MS);
    const timer = setTimeout(() => router.prefetch("/map/open"), Math.random() * spread);
    return () => clearTimeout(timer);
  }, [openSoon, router]);
  // 섬이 보일 때만 저절로 흘러나와요(막히면 첫 터치에). 로딩 · 되찾기 · /map/open 으로 가는 중에는 틀지 않아요
  const bgm = useBgm(CHRISTMAS_BGM, shown);
  const sound = { on: bgm.on, onToggle: () => track("bgm_toggle", { on: bgm.toggle() }) };

  const lostOriginal = useRef(false);
  // 시트를 닫아서 원본을 지운 거예요(잃은 게 아니에요). closeSheet 가 ?new=1 을 지우는 건 시트의 history 칸을 걷은 뒤라,
  // 그 사이 잠깐 isNew 가 true 인 채로 manageUrl 이 비어요
  const sheetClosed = useRef(false);
  useEffect(() => {
    if (isNew && !manageUrl && !sheetClosed.current) {
      lostOriginal.current = true; // 새로고침 등으로 원본이 사라졌어요. 서버엔 해시만 있어 되돌릴 수 없어요
      router.replace("/map");
    }
  }, [isNew, manageUrl, router]);
  useEffect(() => {
    if (!lostOriginal.current || !shown) return;
    lostOriginal.current = false;
    show("관리 링크를 새로 받아 두세요. 메뉴에서 받을 수 있어요");
  }, [shown, show]);
  useEffect(() => { // C10: 관리 링크로 열고 넘어왔어요. 지도가 뜬 뒤 한 번만 알려요
    if (!recovered || !shown || recoveredShown.current) return; // toOpen 이면 /map/open 이 대신 알려요
    recoveredShown.current = true;
    show("내 마일섬을 찾았어요", { done: true });
    router.replace("/map");
  }, [recovered, shown, show, router]);
  useEffect(() => {
    if (!toOpen) return;
    // 0시에 창(메뉴 · 편지 알림 등)이 열려 있으면 그 창의 history 칸을 걷는 뒤로 가기가 이동을 덮어서 빈 화면에 멈춰요. 다 걷은 뒤에 이동해요
    let alive = true;
    afterOverlayClose(() => { if (alive) router.replace(recovered ? "/map/open?recovered=1" : "/map/open"); });
    return () => { alive = false; };
  }, [toOpen, recovered, router]);

  const closeSheet = (saved?: ManageLinkSaved) => {
    qc.removeQueries({ queryKey: queryKeys.pendingManageLink });
    sheetClosed.current = true;
    setManageUrl(null);
    // 새로고침해도 시트가 다시 안 뜨게 ?new=1 을 지워요. 시트의 history 칸을 걷은 뒤 그 아래 칸 주소를 바꿔요.
    // state 를 null 로 넘겨야 Next 가 자기 내부 상태를 복사하고 주소(useSearchParams)도 따라가요. __NA 가 든 state 를 넘기면 Next 가 무시해요
    afterOverlayClose(() => window.history.replaceState(null, "", "/map"));
    if (saved === "copied") {
      track("manage_link_copy", { method: "copy" });
      show("관리용 링크를 복사했어요", { done: true });
    }
  };

  // C09: 세션이 없거나(401) 마일섬이 없는 사람, 또는 쿠키를 잃어 isOwner=false 로 내려온 주인. 관리 링크를 붙여넣어 열어요
  if ((me.isSuccess && !me.data?.milemapId) || (map.data && !map.data.isOwner)) {
    return (
      <ManageLinkEntry
        title={"이 기기엔\n마일섬이 없어요"}
        sub="관리 링크로 열어 주세요"
        hint="카톡 나와의 채팅을 찾아봐요"
        onOpen={(token) => open.mutate(token, {
          onSuccess: () => {
            track("manage_recover", { ok: true });
            router.replace("/map?recovered=1");
          },
          onError: () => track("manage_recover", { ok: false }),
        })}
        opening={open.isPending}
        error={open.isError ? (isUnusableLink(open.error) ? "열 수 없는 링크예요. 가장 최근에 받은 링크인지 확인해 주세요" : "열지 못했어요. 다시 눌러 주세요") : null}
        secondaryLabel="새로 만들기"
        onSecondary={() => router.push("/start")}
      />
    );
  }
  // 서버에 닿지 못함 (5xx · 네트워크). 401 은 useMe 가 null 로 바꿔 줘요.
  // 이미 받은 마일섬이 있으면 재조회(스티커 새 주소 받기 등)가 실패해도 보던 화면을 지켜요.
  // 막 만든 사람은 만들기 전에 받아 둔 「마일섬 없음」이 남아 있어서, 내 정보가 있는지가 아니라 milemapId 가 있는지로 봐요
  if ((me.error && !me.data?.milemapId) || (map.error && !map.data)) {
    const retry = () => (me.error && !me.data?.milemapId ? me.refetch() : map.refetch());
    return (
      <ScreenLayout
        theme="map"
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"마일섬을\n불러오지 못했어요"}</ScreenTitle>}
        cta={<Button onClick={retry}>다시 불러오기</Button>}
      />
    );
  }
  if (!map.data || toOpen) return <><ScreenLayout theme="map" /><MapLoading key="loading" done={toOpen} /></>; // 불러오는 중 · /map/open 으로 가는 중

  const { name, letterCount, pins, shareUrl } = map.data;
  const copyShare = async () => {
    if (!shareUrl) { // 빈 링크를 복사하고 「복사 완료」를 띄우지 않아요
      setMenuOpen(false);
      show("공유 링크를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요");
      return;
    }
    if (await copyText(withSource(shareUrl, "copy"))) {
      track("share_link_share", { method: "copy" });
      setMenuOpen(false);
      show("공유 링크를 복사했어요", { done: true });
    } else { // 복사가 막힌 인앱 브라우저: 링크 박스를 길게 눌러 복사하는 시트로
      setMenuOpen(false);
      setShareOpen(true);
    }
  };
  const renewLink = async () => {
    if (renewing.current) return;
    renewing.current = true;
    try {
      const { manageUrl: url } = await renew.mutateAsync();
      setRenewOpen(false);
      setMenuOpen(false);
      setRenewedUrl(url);
    } catch (e) {
      if (isApiError(e, "NO_SESSION")) { // 쿠키가 사라졌어요 → C09
        setRenewOpen(false);
        setMenuOpen(false);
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
  const seasonEndOpen = shown && status === "CLOSED" && !seasonEndClosed && !hasSeen(seenKeys.seasonEnd(milemapId));
  const closeSeasonEnd = () => {
    markSeen(seenKeys.seasonEnd(milemapId));
    setSeasonEndClosed(true);
  };
  const received = pins.flatMap((p) => (p.letterId === null ? [] : [{ ...p, letterId: p.letterId }])); // 주인일 때만 letterId 가 와요
  const opened = status === "OPENED" || status === "CLOSED";
  const focused = focusPin === null ? null : pins[focusPin];
  const openFocused = () => {
    const at = received.findIndex((p) => p.letterId === focused?.letterId);
    if (at >= 0) setRereadStart(at);
  };
  const closeReread = () => setRereadStart(null);
  // 편지 팝업에서 앞뒤로 넘기면 섬도 그 요정에게 다가가요
  const focusLetter = (letterId: number | null) => {
    const at = pins.findIndex((p) => p.letterId === letterId);
    if (at >= 0) setFocusPin(at);
  };
  const openShare = () => {
    if (!shareUrl) return show("공유 링크를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요");
    setShareOpen(true);
  };
  const creating = isNew && manageUrl !== null;
  const touring = creating && shown;
  // A8: 다른 카드 · 시트 · 토스트를 띄울 일이 없을 때만. 팝업 하나만 보여 줘요
  const arrival = shown && status === "COLLECTING" && !arrivalClosed && !creating && !renewedUrl && !shareOpen && !menuOpen && !renewOpen
    ? findArrival(milemapId, pins) : null;
  const closeArrival = () => {
    markArrivalSeen(milemapId, pins);
    setArrivalClosed(true);
  };

  return (
    <>
    <MyMapScreen
      loading={!shown}
      mapReady={mapReady}
      sound={sound}
      name={name}
      letterCount={letterCount}
      milestone={openCountOf(map.data)}
      countdown={status === "COLLECTING" && untilOpen ? formatCountdown(untilOpen) : null}
      immersive={decorating}
      map={
        <MapScene
          data={map.data}
          tools
          recenter
          focusPin={focusPin}
          focusFace={focusFace}
          onFocusChange={setFocusPin}
          unreadMark={opened}
          decorating={decorating}
          onDecoratingChange={setDecorating}
          focusFrame={rereadStart !== null ? LETTER_REVIEW_FRAME : undefined}
          envelope={focused && rereadStart === null ? (opened ? "open" : "sealed") : null}
          shake={shake}
          onFlatChange={setFlat}
          onReady={() => setMapReady(true)}
        />
      }
      focus={focused && (
        <ElfFocus
          region={regionLabel(focused.departureSigunguCode ?? map.data.ownerSigunguCode)}
          regionCount={pins.filter((p) => p.departureSigunguCode === focused.departureSigunguCode).length}
          nickname={focused.senderNickname}
          owner={name}
          untilOpen={opened ? 0 : status === "COLLECTING" ? untilOpen : 0}
          onOpen={opened && focused.letterId !== null ? openFocused : undefined}
          onBack={rereadStart !== null ? closeReread : () => setFocusPin(null)} // 편지가 떠 있으면 편지만 닫고 요정 앞으로
          flat={flat}
          quiet={rereadStart !== null}
          onEnvelopeTap={() => setShake((n) => n + 1)}
          onStep={(step) => setFocusPin((p) => (p === null ? p : stepElf(pins.length, p, step)))}
          key={focusPin}
        />
      )}
      receiving={status === "COLLECTING"}
      onShare={openShare}
      onLetters={opened && received.length > 0 ? () => router.push("/map/letters") : undefined}
      onMenu={() => setMenuOpen(true)}
      onMilestone={() => { setFocusPin(null); setDecorating(true); }}
    >
      {creating && kakaoEnabled() && <Script src={KAKAO_SDK_SRC} strategy="lazyOnload" />}
      {touring && (
        <MiloTour
          name={name}
          manageUrl={manageUrl}
          sendToKakao={sendToKakao}
          countdown={status === "COLLECTING" && untilOpen ? formatCountdown(untilOpen) : null}
          onSaved={(method) => track("manage_link_copy", { method })}
          onDone={() => { closeSheet(); openShare(); }}
        />
      )}
      {arrival && <LetterArrivalPopup arrival={arrival} onClose={closeArrival} />}
      <MyMenuSheet open={menuOpen} onCopyShare={copyShare} onRenew={() => { setMenuOpen(false); setRenewOpen(true); }} onClose={() => setMenuOpen(false)} />
      <RenewManageLinkDialog open={renewOpen} renewing={renew.isPending} onRenew={renewLink} onClose={() => setRenewOpen(false)} />
      {renewedUrl && <ManageLinkSheet manageUrl={renewedUrl} renewed onSaved={closeRenewed} onClose={() => closeRenewed()} />}
      <SeasonEndDialog
        open={seasonEndOpen}
        onClose={closeSeasonEnd}
        onNewYear={() => { // 1:1 새해 편지는 MVP 에 없어서 안내만 해요
          closeSeasonEnd();
          show("새해 편지는 준비 중이에요");
        }}
      />
      {shareUrl && shareOpen && <ShareScreen name={name} shareUrl={shareUrl} onClose={() => setShareOpen(false)} />}
      {rereadStart !== null && (
        <LetterPopup
          letters={received}
          start={rereadStart}
          center
          onFocus={focusLetter}
          onClose={closeReread}
          onSessionLost={() => { // 쿠키가 사라졌어요 → C09
            closeReread();
            void qc.invalidateQueries({ queryKey: queryKeys.me });
          }}
        />
      )}
      {toast}
    </MyMapScreen>
    <MapLoading key="loading" done={shown} />
    </>
  );
}
