"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

const REFRESH_WAIT_MS = 2000; // me 를 다시 받는 걸 기다리는 최대 시간

/**
 * A01 「내 마일섬 만들기」: 익명 사용자 + 세션 쿠키. 본문 없음, 201 새로 만듦 · 200 이미 있음.
 * 서버가 같은 쿠키에 사용자를 둘 만들지 않아요. 연달아 누르는 건 화면에서 한 번 더 막아요.
 */
export function useStartSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>(endpoints.sessions),
    // 다음 화면이 최신 me 를 보게 다시 받는 걸 기다리되, me 가 안 오면 여기서 멈추지 않게 상한을 둬요 (그 뒤에도 요청은 계속 가요)
    onSuccess: () => Promise.race([
      qc.invalidateQueries({ queryKey: queryKeys.me }),
      new Promise<void>((done) => setTimeout(done, REFRESH_WAIT_MS)),
    ]),
  });
}
