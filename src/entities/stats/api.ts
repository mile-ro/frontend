"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

const writerCountSchema = z.object({ count: z.number().int().nonnegative() });

/**
 * 편지를 한 통 이상 봉인한 사람 수(중복 없이, 초안 제외). 스토리 카드 「요정 N명이 함께하는 중」에 써요(#195, backend#96).
 * 서버가 1분 캐시해서 여기서도 1분 동안 다시 받지 않고, 실패해도 다시 묻지 않아요(카드는 숫자 줄만 빼고 그려요)
 */
export function useWriterCount() {
  return useQuery({
    queryKey: queryKeys.writerCount,
    queryFn: async () => (await api.get(endpoints.writerCount, writerCountSchema)).count,
    staleTime: 60_000,
    retry: false,
  });
}
