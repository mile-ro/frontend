"use client";

import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { mileMapSchema } from "@/entities/christmas-map/model";
import { formatCountdown } from "@/entities/christmas-map/lib/countdown";
import { ALREADY_SENT, envelopeAction, isOneLine, letterMax } from "@/entities/presoma/letter";
import { placeOf, seatOf, type PlaceId, type PresomaActor, type SeatCode } from "@/entities/presoma/model";
import { LetterPopup } from "@/features/christmas-open/ui/LetterPopup";
import { fetchPresomaDraft, sendErrorMessage, useSendPresomaLetter } from "@/features/presoma-letter/api/use-presoma-letter";
import { PresomaWriteSheet } from "@/features/presoma-letter/ui/PresomaWriteSheet";
import { ReceivedSheet } from "@/features/presoma-letter/ui/ReceivedSheet";
import { Fireworks } from "@/seasons/ui/Fireworks";
import { PRESOMA_SIGUNGU } from "@/features/presoma-entry/api/register";
import { PeopleList } from "@/features/presoma-entry/ui/PeopleList";
import { PresomaScene } from "@/features/presoma-map/ui/PresomaScene";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import { ScreenLayout, ScreenTitle, useToast } from "@/shared/ui";
import type { MiloOutfitCode } from "@/seasons/christmas/objects";
import styles from "./PresomaIsland.module.css";

type Draft = { content: string; paper: MiloOutfitCode };
const EMPTY: Draft = { content: "", paper: "MILO_ELF" };

/**
 * S3~S8: 행사장 3D 섬 → 캐릭터를 누르면 아래에 봉투 → 봉투를 누르면 쓰기 · 읽기 · 안내(#221).
 * 3D 를 못 그리는 브라우저는 장소 · 사람 목록(PeopleList)으로 같은 동작을 해요.
 * 편지 수는 섬마다 따로 받아야 해서 입장한 사람의 섬을 90초마다 받아요(목록과 같은 캐시). 내 섬 응답의 pins 로 받은 편지를 읽어요(주인만 letterId 가 와요)
 */
export function PresomaIsland({ roster, mySeat, untilOpen }: { roster: ReadonlyMap<SeatCode, string>; mySeat: SeatCode; untilOpen: number | null }) {
  const qc = useQueryClient();
  const { toast, show } = useToast();
  const send = useSendPresomaLetter();
  const [focusPlace, setFocusPlace] = useState<PlaceId | null>(null);
  const [focusSeat, setFocusSeat] = useState<SeatCode | null>(null);
  const [flat, setFlat] = useState(false);
  const [shake, setShake] = useState(0);
  const [deliverTo, setDeliverTo] = useState<{ seat: SeatCode; nonce: number } | null>(null);
  const [sent, setSent] = useState<ReadonlySet<SeatCode>>(new Set()); // 이번에 편지를 보낸 사람: 아래 봉투를 다시 띄우지 않아요
  const [writing, setWriting] = useState<{ seat: SeatCode; letterId: number } | null>(null);
  const [drafts, setDrafts] = useState<ReadonlyMap<SeatCode, Draft>>(new Map()); // 닫았다 열어도 쓰던 글이 남아요(메모리)
  const [sendError, setSendError] = useState<string | null>(null);
  const [inbox, setInbox] = useState<"list" | number | null>(null); // 받은 편지: 목록 시트 → 한 통씩 읽기(몇 번째부터)
  const [party, setParty] = useState(false); // 0시 오픈 불꽃
  const [asking, setAsking] = useState(false);

  const opened = untilOpen === 0;
  const entered = [...roster];
  const maps = useQueries({
    queries: entered.map(([, mapId]) => ({
      queryKey: queryKeys.milemap(mapId),
      queryFn: () => api.get(endpoints.milemap(mapId), mileMapSchema),
      staleTime: 60_000,
      refetchInterval: 90_000,
    })),
  });
  const actors: PresomaActor[] = entered.map(([seat], i) => ({ seat, letterCount: maps[i]?.data?.letterCount ?? 0, mine: seat === mySeat }));
  const mine = maps[entered.findIndex(([seat]) => seat === mySeat)]?.data;
  const received = (mine?.pins ?? []).flatMap((p) => (p.letterId === null ? [] : [{ ...p, letterId: p.letterId }]));

  const notice = (message: string) => { setShake((n) => n + 1); show(message); };

  const openEnvelope = async (seat: SeatCode) => {
    const name = seatOf(seat)!.nickname;
    const action = envelopeAction({ mine: seat === mySeat, opened, name, left: untilOpen ?? 0 });
    if (action.kind === "notice") return notice(action.message);
    if (action.kind === "read") {
      if (!received.length) return notice("받은 편지가 없어요");
      return setInbox("list");
    }
    if (asking) return;
    setAsking(true);
    try {
      const draft = await fetchPresomaDraft(qc, roster.get(seat)!);
      if (draft.sent) return notice(ALREADY_SENT);
      setSendError(null);
      setWriting({ seat, letterId: draft.letterId });
    } catch (e) {
      notice(sendErrorMessage(e));
    } finally {
      setAsking(false);
    }
  };

  const draftOf = (seat: SeatCode) => drafts.get(seat) ?? EMPTY;
  const editDraft = (seat: SeatCode, next: Partial<Draft>) => setDrafts((m) => new Map(m).set(seat, { ...draftOf(seat), ...next }));

  const submit = () => {
    if (!writing || send.isPending) return;
    const { seat, letterId } = writing, draft = draftOf(seat);
    if (!draft.content.trim()) return;
    setSendError(null);
    send.mutate(
      { milemapId: roster.get(seat)!, letterId, content: draft.content, paper: draft.paper, nickname: seatOf(mySeat)!.nickname, sigunguCode: PRESOMA_SIGUNGU },
      {
        onSuccess: () => {
          setWriting(null);
          setDrafts((m) => { const n = new Map(m); n.delete(seat); return n; });
          setSent((s) => new Set(s).add(seat)); // 보낸 봉투는 날아가고, 아래 자리에서는 사라져요
          setDeliverTo((d) => ({ seat, nonce: (d?.nonce ?? 0) + 1 }));
          show(`${seatOf(seat)!.nickname}님에게 편지를 전달했어요`);
        },
        onError: (e) => setSendError(sendErrorMessage(e)),
      },
    );
  };

  const me = seatOf(mySeat)!;
  // 0시 오픈 불꽃: 화면을 보다가 열린 순간, 또는 열린 뒤 이 브라우저에서 처음 들어왔을 때 한 번. 몇 번 터진 뒤 걷어요
  const wasOpen = useRef<boolean | null>(null);
  const known = untilOpen !== null; // 남은 시간은 1초마다 바뀌어서, 열림 여부만 봐요(타이머가 매초 지워지지 않게)
  useEffect(() => {
    if (!known) return;
    const before = wasOpen.current;
    wasOpen.current = opened;
    if (!opened || before === true) return;
    const KEY = "presoma-open-fireworks";
    let seen = false;
    try { seen = before === null && localStorage.getItem(KEY) === "1"; localStorage.setItem(KEY, "1"); } catch { /* 저장이 막힌 인앱: 들어올 때마다 터져도 괜찮아요 */ }
    if (seen) return;
    setParty(true);
    const t = setTimeout(() => setParty(false), 9000);
    return () => clearTimeout(t);
  }, [opened, known]);

  const sub = opened ? "편지가 열렸어요! 내 요정을 눌러 읽어요" : untilOpen === null ? "12월 29일 0시에 편지가 열려요" : `편지가 열리기까지 ${formatCountdown(untilOpen)}`;
  const target = writing && seatOf(writing.seat);

  // 시트 · 토스트는 화면(main) 안에 둬요. body 바로 아래에 두면 전역 `body > *` 배경이 깔려 화면을 덮어요
  const overlays = (
    <>
      {target && writing && (
        <PresomaWriteSheet
          open
          to={target.nickname}
          from={me.nickname}
          max={letterMax(writing.seat)}
          oneLine={isOneLine(writing.seat)}
          content={draftOf(writing.seat).content}
          onContent={(content) => editDraft(writing.seat, { content })}
          paper={draftOf(writing.seat).paper}
          onPaper={(paper) => editDraft(writing.seat, { paper })}
          sending={send.isPending}
          error={sendError}
          onSend={submit}
          onClose={() => setWriting(null)}
        />
      )}
      <ReceivedSheet open={inbox === "list" && received.length > 0} letters={received} onPick={setInbox} onClose={() => setInbox(null)} />
      {typeof inbox === "number" && received.length > 0 && (
        <LetterPopup
          key={inbox}
          letters={received}
          start={inbox}
          center
          noRegion
          onList={() => setInbox("list")}
          onFocus={() => {}}
          onClose={() => setInbox(null)}
          onSessionLost={() => { setInbox(null); void qc.invalidateQueries({ queryKey: queryKeys.me }); }}
        />
      )}
      {party && <div className={styles.party}><Fireworks loop /></div>}
      {toast}
    </>
  );

  return (
    flat ? (
      <ScreenLayout theme="sky" title={<ScreenTitle sub={sub}>{`${placeOf(mySeat).team}의 ${me.nickname}`}</ScreenTitle>}>
        <PeopleList roster={roster} mySeat={mySeat} onPick={(seat) => void openEnvelope(seat)} />
        {overlays}
      </ScreenLayout>
    ) : (
      <main className={styles.screen} data-theme="map">
        <PresomaScene
          actors={actors}
          focusPlace={focusPlace}
          focusSeat={focusSeat}
          onFocusPlace={(place) => { setFocusPlace(place); setFocusSeat(null); }}
          onFocusSeat={setFocusSeat}
          envelope={focusSeat && !sent.has(focusSeat) ? "sealed" : null}
          shake={shake}
          deliverTo={deliverTo}
          onFlatChange={setFlat}
        />
        <header className={styles.head}>
          <h1 className={styles.who}>{`${placeOf(mySeat).team}의 ${me.nickname}`}</h1>
          <p className={styles.sub}>{sub}</p>
        </header>
        {focusSeat && !sent.has(focusSeat) && (
          <button type="button" className={styles.envelope} aria-label={`${seatOf(focusSeat)!.nickname}의 봉투 열기`} aria-busy={asking || undefined} onClick={() => void openEnvelope(focusSeat)} />
        )}
        {overlays}
      </main>
    )
  );
}
