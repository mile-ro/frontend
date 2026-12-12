"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import { mileMapSchema } from "./model";

/** 마일섬 보기. 404 MAILBOX_NOT_FOUND 는 쓰는 쪽에서 ApiError 로 받아요. id 가 없으면(null) 부르지 않아요 */
export function useMileMap(milemapId: string | null) {
  return useQuery({
    queryKey: queryKeys.milemap(milemapId ?? ""),
    queryFn: ({ signal }) => api.get(endpoints.milemap(milemapId ?? ""), mileMapSchema, { signal }),
    enabled: Boolean(milemapId),
  });
}

/** 핀 스티커 주소(5분 유효)가 만료되면 보고 있는 마일섬을 다시 받아 새 주소로 바꿔요 */
export function useRefreshMileMaps() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: queryKeys.milemaps });
}
