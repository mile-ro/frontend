import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { openedLetterSchema } from "@/entities/letter/model";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

const openLetter = (letterId: number) => api.post(endpoints.letterOpen(letterId), undefined, openedLetterSchema);

/**
 * C06 받은 편지 한 통 열기. POST 지만 다시 열어도 같은 값이라(처음 연 시각만 서버가 남겨요) 쿼리로 들고 있어요.
 * 본문 · 사진 주소는 이 응답에만 와요. 사진 주소는 짧게 유효해서 오래 캐시하지 않아요(10분)
 */
export function useOpenLetter(letterId: number | null) {
  return useQuery({
    queryKey: queryKeys.openedLetter(letterId ?? -1),
    queryFn: () => openLetter(letterId!),
    enabled: letterId !== null,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: false, // 실패하면 편지지 자리에 「다시 열기」를 보여요
  });
}

/** 다음 편지를 미리 열어 두면 넘길 때 기다리지 않아요 */
export function usePrefetchLetter() {
  const qc = useQueryClient();
  return useCallback(
    (letterId: number) => qc.prefetchQuery({ queryKey: queryKeys.openedLetter(letterId), queryFn: () => openLetter(letterId), staleTime: 5 * 60_000 }),
    [qc],
  );
}
