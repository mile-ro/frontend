"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

/**
 * A01 「내 마일맵 만들기」: 익명 사용자 + 세션 쿠키. 본문 없음, 201 새로 만듦 · 200 이미 있음.
 * 서버가 같은 쿠키에 사용자를 둘 만들지 않아요. 연달아 누르는 건 화면에서 한 번 더 막아요.
 */
export function useStartSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>(endpoints.sessions),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.me }),
  });
}
