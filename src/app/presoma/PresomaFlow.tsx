"use client";

import { useQueryClient } from "@tanstack/react-query";
import Script from "next/script";
import { useRef, useState, type ReactNode } from "react";
import { useUntilOpen } from "@/entities/christmas-map/lib/countdown";
import { PRESOMA_OPENS_AT } from "@/entities/presoma/letter";
import { lookOf, placeOf, seatOf, type SeatCode } from "@/entities/presoma/model";
import { useMe } from "@/entities/user/api";
import { ManageLinkSheet } from "@/features/manage-link/ui/ManageLinkSheet";
import { createMapErrorMessage, useCreateMap } from "@/features/onboarding/api/use-create-map";
import { PRESOMA_SIGUNGU, registerToRoster } from "@/features/presoma-entry/api/register";
import { fetchRoster, useRoster } from "@/features/presoma-entry/api/use-roster";
import { usePending, useUnsavedLink, writePending, writeUnsavedLink, type Pending } from "@/features/presoma-entry/lib/pending";
import { CharacterPicker } from "@/features/presoma-entry/ui/CharacterPicker";
import { MiloStage } from "@/features/map-letter/ui/MiloStage";
import { ApiError, isApiError } from "@/shared/api/http";
import { KAKAO_SDK_SRC, kakaoEnabled } from "@/shared/lib/kakao";
import { queryKeys } from "@/shared/query/keys";
import { Button, ScreenLayout, ScreenTitle } from "@/shared/ui";
import { PresomaIsland } from "./PresomaIsland";

const TAKEN = "다른 사람이 이 이름을 먼저 골랐어요. 본인이 맞다면 운영진에게 알려 주세요";

/**
 * /presoma: 캐릭터가 없으면 S1(고르기) → 섬 만들기 → 명부 등록 → S2(관리 링크), 있으면 받는 사람 목록(S4).
 * 캐릭터가 있으면 행사장 3D 섬과 편지 쓰기 · 읽기(PresomaIsland, #221)로 가요.
 */
export function PresomaFlow() {
  const qc = useQueryClient();
  const me = useMe();
  const roster = useRoster();
  const create = useCreateMap();
  const untilOpen = useUntilOpen(PRESOMA_OPENS_AT);
  const saved = usePending();
  const [made, setMade] = useState<Pending | null>(null); // 이번 화면에서 만든 것 (저장이 막힌 브라우저 대비)
  const unsavedLink = useUnsavedLink(); // 카카오 페이지에 갔다 돌아왔을 때
  const [madeLink, setMadeLink] = useState<string | null>(null);
  const [linkClosed, setLinkClosed] = useState(false);
  const manageUrl = linkClosed ? null : madeLink ?? unsavedLink;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false); // 명부 편지는 한 통이라, 보냈는데 내 섬이 안 올라갔으면 운영진만 풀 수 있어요
  const busy = useRef(false);

  const myId = me.data?.milemapId ?? null;
  const mySeat = [...(roster.data ?? [])].find(([, id]) => id === myId)?.[0];
  const pending = made ?? saved;
  const unfinished = myId && pending?.milemapId === myId ? pending : null; // 섬은 있는데 명부에 없음

  const submit = async (seat: SeatCode) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    let milemapId = myId;
    try {
      const owner = (await fetchRoster(qc)).get(seat);
      if (owner && owner !== myId) return setError(TAKEN);
      if (!milemapId) {
        const map = await create.mutateAsync({ name: seatOf(seat)!.nickname, sigunguCode: PRESOMA_SIGUNGU });
        milemapId = map.milemapId;
        setMadeLink(map.manageUrl);
        writeUnsavedLink(map.manageUrl);
      }
      const next = { seat, milemapId };
      writePending(next);
      setMade(next);
      await registerToRoster(seat, milemapId);
      if (![...(await fetchRoster(qc)).values()].includes(milemapId)) setBlocked(true);
    } catch (e) {
      if (isApiError(e, "MAILBOX_ALREADY_EXISTS")) await qc.invalidateQueries({ queryKey: queryKeys.me });
      else if (!milemapId) setError(createMapErrorMessage(e));
      else setError(e instanceof ApiError ? e.message : "등록하지 못했어요. 다시 눌러 주세요");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  /** 캐릭터 확인: 편지 쓰기 첫 화면과 같은 3D 눈섬에 내 캐릭터가 떨어지며 나타나요(사람마다 새로 그려요) */
  const stage = (seat: SeatCode, screen: ReactNode) => {
    const look = lookOf(seat);
    return (
      <MiloStage key={seat} outfit={look.outfit} look={{ elfColor: look.elfColor, team: look.outfit === "elf" ? { leader: look.leader } : null }} shot="pick">
        {screen}
      </MiloStage>
    );
  };

  const closeSheet = () => {
    qc.removeQueries({ queryKey: queryKeys.pendingManageLink });
    writeUnsavedLink(null);
    setLinkClosed(true);
  };

  const screen = () => {
    if (manageUrl) {
      return (
        <ScreenLayout theme="sky">
          {kakaoEnabled() && <Script src={KAKAO_SDK_SRC} strategy="lazyOnload" />}
          <ManageLinkSheet manageUrl={manageUrl} openDate="12월 29일 0시" visitAt="12월 29일 0시에" copyable onSaved={closeSheet} onClose={closeSheet} />
        </ScreenLayout>
      );
    }
    if (saving) return <ScreenLayout theme="sky" title={<ScreenTitle center>{"캐릭터를\n만들고 있어요"}</ScreenTitle>} />;
    if ((me.isError && me.data === undefined) || (roster.isError && !roster.data)) {
      return (
        <ScreenLayout
          theme="sky"
          title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"행사장을\n불러오지 못했어요"}</ScreenTitle>}
          cta={<Button onClick={() => { void me.refetch(); void roster.refetch(); }}>다시 불러오기</Button>}
        />
      );
    }
    if (me.data === undefined || !roster.data) return <ScreenLayout theme="sky" />;
    if (mySeat) return <PresomaIsland roster={roster.data} mySeat={mySeat} untilOpen={untilOpen} />;
    if (blocked) {
      return <ScreenLayout theme="sky" title={<ScreenTitle sub="운영진에게 알려 주세요. 명부를 정리한 뒤 다시 열면 등록할 수 있어요">{"참가자 등록이\n막혔어요"}</ScreenTitle>} />;
    }
    if (myId && !unfinished) {
      return <ScreenLayout theme="sky" title={<ScreenTitle sub="시크릿 창이나 다른 브라우저에서 들어와 주세요">{"이 브라우저에는\n이미 마일섬이 있어요"}</ScreenTitle>} />;
    }
    if (unfinished && !roster.data.has(unfinished.seat)) {
      return (
        <ScreenLayout
          theme="sky"
          title={<ScreenTitle sub={error ?? `${placeOf(unfinished.seat).team}의 ${seatOf(unfinished.seat)!.nickname}`}>{"참가자 등록을\n마치지 못했어요"}</ScreenTitle>}
          cta={<Button onClick={() => submit(unfinished.seat)}>다시 시도</Button>}
        />
      );
    }
    return <CharacterPicker taken={roster.data} error={error} onCreate={submit} stage={stage} />;
  };

  return screen();
}
