"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { track } from "@/analytics/track";
import { useMileMap } from "@/entities/christmas-map/api";
import { useMe } from "@/entities/user/api";
import { LetterBook } from "@/features/christmas-open/ui/LetterBook";
import { heldManageUrl } from "@/features/manage-link/lib/held-token";
import { hasSeen, seenKeys } from "@/shared/lib/seen-once";
import { queryKeys } from "@/shared/query/keys";
import { Button, ScreenLayout, ScreenTitle } from "@/shared/ui";

/**
 * /map/letters = 편지 모아 보기 (주인만, 오픈 뒤). 세션 없음 · 남의 마일섬 · 오픈 전 · 편지 0통이면 /map 이 알아서 맞는 화면을 보여요.
 * 다 읽기 전에 주소로 들어와도 /map 으로 보내요(전체 저장이 안 읽은 편지까지 열어 버려요).
 * 한 통을 끝내 못 연 채 다 읽었으면 상태가 READY_TO_OPEN 으로 남아서, 마무리 인사에서 온 표시(allRead)가 있으면 들어올 수 있어요
 */
export function LettersPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const map = useMileMap(me.data?.milemapId ?? null);
  const pins = useMemo(
    () => (map.data?.pins ?? []).flatMap((p) => (p.letterId === null ? [] : [{ ...p, letterId: p.letterId }])), // 주인일 때만 letterId 가 와요
    [map.data?.pins],
  );
  const milemapId = me.data?.milemapId;
  const unread = map.data?.status === "READY_TO_OPEN" && !!milemapId && !hasSeen(seenKeys.allRead(milemapId));
  const wrong = (me.isSuccess && !milemapId) || unread || (!!map.data && (!map.data.isOwner || map.data.status === "COLLECTING" || pins.length === 0));
  useEffect(() => {
    if (wrong) router.replace("/map");
  }, [wrong, router]);

  const viewed = useRef(false);
  const count = pins.length;
  useEffect(() => {
    if (viewed.current || wrong || !count) return;
    viewed.current = true;
    track("letter_book_view", { letter_count: count });
  }, [wrong, count]);

  const sessionLost = useCallback(() => { // 쿠키가 사라졌어요 → /map 에서 관리 링크로 되찾기(C09)
    void qc.invalidateQueries({ queryKey: queryKeys.me });
    router.replace("/map");
  }, [qc, router]);
  const back = () => (window.history.length > 1 ? router.back() : router.replace("/map"));

  if ((me.error && !me.data?.milemapId) || (map.error && !map.data)) {
    return (
      <ScreenLayout
        theme="sky"
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"편지를\n불러오지 못했어요"}</ScreenTitle>}
        cta={<Button onClick={() => (me.error && !me.data?.milemapId ? me.refetch() : map.refetch())}>다시 불러오기</Button>}
      />
    );
  }
  if (!map.data || wrong) return <ScreenLayout theme="sky" />;
  return <LetterBook name={map.data.name} pins={pins} getManageUrl={() => (milemapId ? heldManageUrl(milemapId) : null)} onBack={back} onSessionLost={sessionLost} />;
}
