"use client";

import dynamic from "next/dynamic";
import { notFound, useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { CHRISTMAS_BGM } from "@/seasons/christmas/bgm";
import { useBgm } from "@/shared/lib/bgm";
import { useMileMap } from "@/entities/christmas-map/api";
import { formatCountdown, useRefetchAtOpen, useUntilOpen } from "@/entities/christmas-map/lib/countdown";
import { openCountOf } from "@/entities/christmas-map/milestones";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { useMe } from "@/entities/user/api";
import { ElfFocus } from "@/features/christmas-map/ui/ElfFocus";
import { MapLoading } from "@/features/christmas-map/ui/MapLoading";
import { VisitorMapScreen } from "@/features/christmas-map/ui/VisitorMapScreen";
import { useStartSession } from "@/features/onboarding/api/use-start-session";
import { isApiError } from "@/shared/api/http";
import { afterOverlayClose, useBackToClose } from "@/shared/lib/back-to-close";
import { Button, Dialog, ScreenLayout, ScreenTitle, SheetActions, useToast } from "@/shared/ui";
import { stepElf } from "@/entities/christmas-map/island-shape";

// three.js · 시군구 다각형(약 1.8MB)이 첫 청크에 안 들어가게 3D 지도는 나눠서 불러온다 (서버에서는 그리지 않음)
const loadMapScene = () => import("@/features/christmas-map/ui/MapScene");
const MapScene = dynamic(() => loadMapScene().then((m) => m.MapScene), { ssr: false });
const MAX_WAIT_MS = 3000; // 마일섬 정보를 받고도 섬이 이보다 늦으면 로딩 화면을 먼저 걷어요(글 · 버튼부터 쓰게). 섬은 다 되면 떠올라요
const WAIT_ME_MS = 2000; // 「편지 쓰기」를 눌렀는데 내 상태(/api/me)가 아직 안 왔을 때 기다리는 최대 시간. 넘으면 모달 없이 진행해요
const LEAVE_MS = 300; // 「편지 쓰기」를 누르고 섬이 사라지는 시간(VisitorMapScreen.module.css data-leaving 과 같아요)

/**
 * /c/[mapId] = C01 친구 마일섬. 공유 링크(스토리)로 들어온 사람이 로그인 없이 봐요.
 * - 주인(쿠키가 있는 주인, isOwner)이면 /map 으로. 쿠키를 잃은 주인은 친구처럼 보여서 「나도 받아 보기」 → /start 의 「이미 마일섬이 있으신가요?」로 /map(C09)에 가요
 * - 「편지 쓰기」: 내 마일섬이 이미 있으면 먼저 묻고(「편지 쓰기」 계속 · 「내 마일섬 보기」 /map), 세션이 없으면 POST /api/sessions 후 /c/[mapId]/write (C02)
 * - 「나도 받아 보기」: 이미 마일섬이 있으면 /map, 없으면 /start (A02)
 * - 12/25 0시가 지나면(status 가 COLLECTING 이 아님) 새 편지를 못 남겨요
 * - 요정을 누르면 다가가서 지역 · 남은 시간을 보여요(ElfFocus). 편지는 주인만 열어요
 * - 없는 마일섬(404) → not-found
 */
export function VisitorMapPage() {
  const { mapId } = useParams<{ mapId: string }>();
  const router = useRouter();
  const map = useMileMap(mapId);
  const me = useMe();
  const start = useStartSession();
  const untilOpen = useUntilOpen();
  useRefetchAtOpen(mapId, map.data?.status, untilOpen);
  const { toast, show } = useToast();
  const busy = useRef(false); // isPending 처럼 다음 렌더에야 바뀌면 빠른 두 번 누름을 못 막아서 ref 로
  const [writing, setWriting] = useState(false);
  const [hasMineOpen, setHasMineOpen] = useState(false); // 이 브라우저에 이미 내 마일섬이 있을 때 편지 쓰기 전에 묻는 모달
  const [focusPin, setFocusPin] = useState<number | null>(null);
  const [flat, setFlat] = useState(false); // 3D 를 못 그려 2D 섬일 때
  const [shake, setShake] = useState(0); // 봉투를 누를 때마다 3D 봉투가 부들부들 // 다가가 있는 요정
  useBackToClose(focusPin !== null, () => setFocusPin(null));

  // 섬이 그려질 때까지 로딩 화면으로 덮었다가 한 번에 보여요. 3D 코드는 마일섬 정보를 기다리지 않고 같이 받아요
  const [mapReady, setMapReady] = useState(false);
  const [late, setLate] = useState(false);
  useEffect(() => {
    void loadMapScene().catch(() => {}); // 실패하면 MapScene 이 그려질 때 다시 받아요
  }, []);
  const hasMap = Boolean(map.data);
  const shown = hasMap && (mapReady || late); // 로딩 화면이 걷혔어요
  useEffect(() => {
    if (!hasMap) return;
    const timer = setTimeout(() => setLate(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [hasMap]);

  // 섬을 보는 동안 편지 쓰기 화면과 3D 무대를 미리 받아 둬요. 눌렀을 때 빈 무대를 기다리지 않게요
  const writePath = `/c/${encodeURIComponent(mapId)}/write`;
  const canWrite = map.data?.status === "COLLECTING" && !map.data.isOwner;
  useEffect(() => {
    if (!canWrite || !shown) return;
    router.prefetch(writePath);
    void import("@/features/map-letter/lib/milo-stage").catch(() => {}); // 실패하면 편지 쓰기 화면이 다시 받아요
  }, [canWrite, shown, router, writePath]);
  const [leaving, setLeaving] = useState(false);
  // 뒤로 돌아오면 섬을 다시 보여요. Next 는 떠난 화면을 지우지 않고 숨겨 두는데(Activity), 숨길 때 effect 정리가 불려서 여기서 되돌려요
  useEffect(() => () => setLeaving(false), []);

  const isOwner = Boolean(map.data?.isOwner);
  // 섬이 보일 때만 저절로 흘러나와요(막히면 첫 터치에)
  const bgm = useBgm(CHRISTMAS_BGM, shown && !isOwner);
  const sound = { on: bgm.on, onToggle: () => track("bgm_toggle", { on: bgm.toggle() }) };
  useEffect(() => {
    if (isOwner) router.replace("/map");
  }, [isOwner, router]);

  const visited = useRef(false);
  useEffect(() => {
    if (!map.data || visited.current) return;
    visited.current = true;
    track("visit_map", {
      is_owner: map.data.isOwner,
      write_available: !map.data.isOwner && map.data.status === "COLLECTING" && untilOpen !== 0, // 마감 뒤 방문은 작성 전환율에서 빼려고
    });
  }, [map.data, untilOpen]);
  const tapped = useRef(false);

  if (map.error && isApiError(map.error) && map.error.status === 404) notFound();

  // 서버에 닿지 못함 (5xx · 네트워크). 이미 받은 마일섬이 있으면 재조회(스티커 새 주소 받기 등)가 실패해도 보던 화면을 지켜요
  if (map.error && !map.data) {
    return (
      <ScreenLayout
        theme="map"
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"마일섬을\n불러오지 못했어요"}</ScreenTitle>}
        cta={<Button onClick={() => map.refetch()}>다시 불러오기</Button>}
      />
    );
  }
  if (!map.data || isOwner) return <><ScreenLayout theme="map" /><MapLoading key="loading" done={false} /></>; // 불러오는 중 · /map 으로 가는 중

  const closed = map.data.status !== "COLLECTING" || untilOpen === 0;

  const onWrite = async () => {
    if (busy.current) return;
    setHasMineOpen(false);
    busy.current = true;
    setWriting(true);
    setLeaving(true);
    try {
      await Promise.all([
        me.data ? null : start.mutateAsync(), // 세션이 없거나 아직 모름. 이미 있으면 서버가 200 으로 그대로 둬요
        new Promise((done) => setTimeout(done, LEAVE_MS)),
      ]);
      router.push(writePath);
    } catch {
      setLeaving(false);
      show("편지를 쓰러 가지 못했어요. 다시 눌러 주세요");
    } finally {
      // 뒤로 가기로 돌아오면 Next 가 이 화면 상태를 그대로 살려 둬요. 풀어 두지 않으면 다시 못 눌러요
      busy.current = false;
      setWriting(false);
    }
  };

  // 내 마일섬이 있는지 모르는 채(me 로딩 중)로 누르면 모달을 건너뛰지 않게 잠깐 기다려요. 실패 · 시간 초과면 모른 채로 기존대로 진행해요
  const onWriteTap = async () => {
    if (busy.current) return;
    if (!tapped.current) { // 기다림 · 모달보다 먼저, 화면마다 처음 한 번
      tapped.current = true;
      track("letter_write_tap", { me_state: me.data?.milemapId ? "has_map" : me.data !== undefined ? "no_map" : me.isPending ? "pending" : "unknown" });
    }
    let mine = Boolean(me.data?.milemapId);
    if (me.isPending) {
      busy.current = true;
      setWriting(true);
      try {
        const waited = await Promise.race([
          me.refetch({ cancelRefetch: false }), // 이미 가는 요청을 그대로 기다려요(끊고 다시 보내면 더 늦어져요)
          new Promise<null>((done) => setTimeout(() => done(null), WAIT_ME_MS)),
        ]);
        mine = Boolean(waited?.data?.milemapId);
      } finally {
        busy.current = false;
        setWriting(false);
      }
    }
    if (mine) setHasMineOpen(true);
    else await onWrite();
  };

  const { pins, name, ownerSigunguCode } = map.data;
  const focused = focusPin === null ? null : pins[focusPin];
  const loading = !shown;
  return (
    <>
    <VisitorMapScreen
      loading={loading}
      leaving={leaving}
      mapReady={mapReady}
      sound={sound}
      name={name}
      letterCount={map.data.letterCount}
      milestone={openCountOf(map.data)}
      countdown={!closed && untilOpen !== null ? formatCountdown(untilOpen) : null}
      closed={closed}
      map={
        <MapScene
          data={map.data} tools={false} recenter focusPin={focusPin} onFocusChange={setFocusPin} focusFace={focused?.characterFaceUrl}
          envelope={focused ? "sealed" : null} shake={shake} onFlatChange={setFlat} onReady={() => setMapReady(true)}
          // 친구는 열린 뒤에도 못 열어요: 봉해진 봉투를 누르면 부들부들 + 「편지는 ○○만 열어볼 수 있어요」
        />
      }
      focus={focused && (
        <ElfFocus
          region={regionLabel(focused.departureSigunguCode ?? ownerSigunguCode)}
          regionCount={pins.filter((p) => p.departureSigunguCode === focused.departureSigunguCode).length}
          nickname={focused.senderNickname}
          owner={name}
          visitor
          untilOpen={closed ? 0 : untilOpen}
          onBack={() => setFocusPin(null)}
          flat={flat}
          onEnvelopeTap={() => setShake((n) => n + 1)}
          onStep={(step) => setFocusPin((p) => (p === null ? p : stepElf(pins.length, p, step)))}
          key={focusPin}
        />
      )}
      writing={writing}
      onWrite={() => void onWriteTap()}
      onMakeMine={() => router.push(closed || me.data?.milemapId ? "/map" : "/start")} // 0시가 지났으면 「받은 편지 보기」라 /map 으로(없으면 관리 링크 입력). 이미 마일섬이 있으면 새로 만들지 않고 내 마일섬으로
      toast={toast}
      dialog={
        <Dialog
          open={hasMineOpen}
          onClose={() => setHasMineOpen(false)}
          title={me.data?.milemapName ? `${me.data.milemapName}님, 이미 마일섬이 있어요!` : "이미 마일섬이 있어요!"}
          description={`${name}님에게 편지를 쓸까요,\n내 마일섬으로 갈까요?`}
        >
          <SheetActions stack>
            <Button onClick={() => void onWrite()}>편지 쓰기</Button>
            <Button variant="text" onClick={() => { setHasMineOpen(false); afterOverlayClose(() => router.push("/map")); }}>내 마일섬 보기</Button>
          </SheetActions>
        </Dialog>
      }
    />
    <MapLoading key="loading" done={!loading} />
    </>
  );
}
