"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createdMapSchema } from "@/entities/christmas-map/model";
import { api, ApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

type Input = { name: string; sigunguCode: string };

/**
 * A07 「마일맵 만들기」: 이름 + 시군구 코드로 마일맵을 만들어요.
 * - 세션 없이 /start 로 바로 들어온 사람(401 NO_SESSION)은 세션을 만들고 한 번만 다시 보내요
 * - 응답의 관리 링크 원본은 쿼리 캐시(메모리)에만 둬요. C00 시트(/map?new=1)가 꺼내 저장하게 해요
 */
export function useCreateMap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => {
      const create = () => api.post(endpoints.milemaps, input, createdMapSchema);
      try {
        return await create();
      } catch (e) {
        if (!(e instanceof ApiError && e.code === "NO_SESSION")) throw e;
        await api.post<void>(endpoints.sessions);
        return create();
      }
    },
    onSuccess: (map) => {
      qc.setQueryData(queryKeys.pendingManageLink, map.manageUrl);
      return qc.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

/** 만들기 실패 안내. 409 는 화면에서 /map 으로 보내요 */
export function createMapErrorMessage(e: unknown) {
  if (e instanceof ApiError) {
    if (e.code === "INVALID_LOCATION") return "지역을 다시 골라 주세요";
    if (e.code === "SEASON_CLOSED") return "마일맵은 12월에만 만들 수 있어요";
    if (e.status === 400) return "이름을 다시 확인해 주세요";
  }
  return "마일맵을 만들지 못했어요. 다시 눌러 주세요";
}
