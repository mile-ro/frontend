"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import { mileMapSchema } from "@/entities/christmas-map/model";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { publicEnv } from "@/shared/config/public-env";
import { queryKeys } from "@/shared/query/keys";
import { parseRoster } from "../lib/roster";

const rosterQuery = {
  queryKey: queryKeys.milemap(publicEnv.presomaRosterId),
  queryFn: () => api.get(endpoints.milemap(publicEnv.presomaRosterId), mileMapSchema),
};

/** 참가자 명부: 자리 → 섬 ID. 다른 기기에서 만든 캐릭터가 보이게 60초마다 다시 받아요 */
export function useRoster() {
  return useQuery({ ...rosterQuery, select: (map) => parseRoster(map.pins), refetchInterval: 60_000 });
}

/** 방금 상태의 명부 (만들기 직전 · 직후 확인) */
export const fetchRoster = async (qc: QueryClient) => parseRoster((await qc.fetchQuery({ ...rosterQuery, staleTime: 0 })).pins);

/** 관리 링크로 연 섬이 프리소마 캐릭터인지. 개발 서버가 아니거나 명부를 못 받으면 아니라고 봐요(원래 흐름 유지) */
export async function isPresomaCharacter(milemapId: string) {
  if (publicEnv.appEnv !== "dev") return false;
  try {
    return [...parseRoster((await rosterQuery.queryFn()).pins).values()].includes(milemapId);
  } catch {
    return false;
  }
}
