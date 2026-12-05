"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import { mileMapSchema } from "./model";

/** 마일맵 보기. 404 MAILBOX_NOT_FOUND 는 쓰는 쪽에서 ApiError 로 받아요. id 가 없으면(null) 부르지 않아요 */
export function useMileMap(milemapId: string | null) {
  return useQuery({
    queryKey: queryKeys.milemap(milemapId ?? ""),
    queryFn: ({ signal }) => api.get(endpoints.milemap(milemapId ?? ""), mileMapSchema, { signal }),
    enabled: Boolean(milemapId),
  });
}
