"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

const statsSchema = z.object({ userCount: z.number().int().nonnegative() });

/**
 * 마일로를 함께 쓰는 사람 수. 스토리 카드 「요정 N명이 함께하는 중」에 써요(#195).
 * 자주 바뀌지 않아서 5분 동안 다시 받지 않고, 실패해도 다시 묻지 않아요(카드는 숫자 줄만 빼고 그려요)
 */
export function useUserCount() {
  return useQuery({
    queryKey: queryKeys.stats,
    queryFn: async () => (await api.get(endpoints.stats, statsSchema)).userCount,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
