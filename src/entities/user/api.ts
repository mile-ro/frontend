"use client";

import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import { meSchema, type Me } from "./model";

/** 내 상태. 401 NO_SESSION 은 오류가 아니라 「처음 온 사람」이라 null 로 돌려줘요 */
export function useMe() {
  return useQuery<Me | null>({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        return await api.get(endpoints.me, meSchema);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
  });
}
