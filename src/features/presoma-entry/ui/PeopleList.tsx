"use client";

import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { mileMapSchema } from "@/entities/christmas-map/model";
import { PLACES, type PlaceId, type SeatCode } from "@/entities/presoma/model";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { queryKeys } from "@/shared/query/keys";
import { Button, List, ListRow } from "@/shared/ui";
import styles from "./Presoma.module.css";

/** S4: 장소 → 사람. 편지 수는 섬마다 따로 받아야 해서 고른 장소의 것만 60초 간격 이상으로 받아요 */
export function PeopleList({ roster, mySeat, onPick }: { roster: ReadonlyMap<SeatCode, string>; mySeat: SeatCode; onPick: (seat: SeatCode) => void }) {
  const [placeId, setPlaceId] = useState<PlaceId | null>(null);
  useBackToClose(placeId !== null, () => setPlaceId(null));
  const place = PLACES.find((p) => p.id === placeId);
  const here = (place?.seats ?? []).filter((s) => roster.has(s.code)); // 입장한 사람의 섬만 받아요
  const results = useQueries({
    queries: here.map((s) => {
      const mapId = roster.get(s.code)!;
      return {
        queryKey: queryKeys.milemap(mapId),
        queryFn: () => api.get(endpoints.milemap(mapId), mileMapSchema),
        staleTime: 60_000,
        refetchInterval: 60_000, // 목록을 켜 둔 채로도 새 편지 수가 보이게
      };
    }),
  });
  const counts = new Map(here.map((s, i) => [s.code, results[i]?.data?.letterCount]));

  if (!place) {
    return (
      <List>
        {PLACES.map((p) => (
          <ListRow key={p.id} nav title={p.team} sub={p.id === "rv" ? "후기 남기기" : `${p.seats.filter((s) => roster.has(s.code)).length}/${p.seats.length}명 입장`} onClick={() => setPlaceId(p.id)} />
        ))}
      </List>
    );
  }
  return (
    <>
      <Button variant="text" onClick={() => window.history.back()}>다른 장소 보기</Button>
      <List>
        {place.seats.map((s) => {
          const count = counts.get(s.code);
          const entered = roster.has(s.code);
          return (
            <ListRow
              key={s.code} nav disabled={!entered} className={styles.row} onClick={() => onPick(s.code)}
              title={s.code === mySeat ? `${s.nickname} (나)` : s.nickname}
              sub={!entered ? "입장 전" : count === undefined ? s.role : `${s.role} · 편지 ${count}통`}
            />
          );
        })}
      </List>
    </>
  );
}
