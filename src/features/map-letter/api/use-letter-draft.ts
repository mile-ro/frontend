"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { letterDraftSchema, letterSchema, nicknameSchema, type Letter } from "@/entities/letter/model";
import { api, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

/**
 * C02 에 들어가면 이 마일맵에 쓸 초안을 받아요.
 * - POST /api/letters: 새 초안이면 201, 쓰던 초안이 있으면 서버가 그 초안을 200 으로 돌려줘요(마일맵마다 초안 하나)
 * - 이어 쓰기용 본문은 GET /api/letters/{id} 로 받아요
 * - 세션 없이 주소로 바로 들어온 사람(401 NO_SESSION)은 세션을 만들고 한 번만 다시 보내요
 * POST 지만 같은 초안을 돌려줘서 여러 번 불러도 괜찮아요. 그래서 쿼리로 두고 캐시를 같이 써요
 */
export function useLetterDraft(milemapId: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: queryKeys.letterDraft(milemapId),
    queryFn: async ({ signal }): Promise<Letter> => {
      const create = () => api.post(endpoints.letters, { milemapId }, letterDraftSchema, { signal });
      let draft;
      try {
        draft = await create();
      } catch (e) {
        if (!isApiError(e, "NO_SESSION")) throw e;
        await api.post<void>(endpoints.sessions);
        await qc.invalidateQueries({ queryKey: queryKeys.me });
        draft = await create();
      }
      return api.get(endpoints.letter(draft.letterId), letterSchema, { signal });
    },
    staleTime: Infinity, // 쓰는 동안 다시 부르지 않아요. 본문은 화면 상태가 최신이에요
  });
}

/** 「다시 뽑기」: 지금과 다른 이름을 받아요. 서버에 바로 저장돼요 */
export function useRerollNickname(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (letterId: number) => api.post(endpoints.letterNickname(letterId), undefined, nicknameSchema),
    onSuccess: ({ senderNickname }) =>
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, senderNickname }),
  });
}

/** 초안을 못 받았을 때 안내. 닫힘 · 주인 · 없는 마일맵은 화면이 따로 처리해요 */
export function letterDraftErrorMessage(e: unknown) {
  if (isApiError(e, "MAILBOX_CLOSED")) return "편지를 받는 시간이 끝났어요";
  if (isApiError(e, "NETWORK_ERROR")) return "인터넷 연결을 확인해 주세요";
  return "편지지를 불러오지 못했어요";
}
