"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { letterDraftSchema, letterSchema, nicknameSchema, type Letter } from "@/entities/letter/model";
import { api, ApiError, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

/**
 * C02 에 들어가면 이 마일섬에 쓸 초안을 받아요.
 * - POST /api/letters: 새 초안이면 201, 쓰던 초안이 있으면 서버가 그 초안을 200 으로 돌려줘요(마일섬마다 초안 하나)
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

/**
 * 사진 · 얼굴 · 스티커 주소(5분 유효)가 만료되면 편지를 다시 받아 해당 주소만 바꿔요.
 * 본문 · 사진 위치는 화면 상태가 최신이라 건드리지 않아요. 방금 고른 사진 · 스티커(blob:)는 만료가 없어서 그대로 둬요
 */
export function useRefreshDraftImages(milemapId: string) {
  const qc = useQueryClient();
  return useCallback(async () => {
    const key = queryKeys.letterDraft(milemapId);
    const before = qc.getQueryData<Letter>(key);
    if (!before) return;
    let fresh: Letter;
    try {
      fresh = await api.get(endpoints.letter(before.letterId), letterSchema);
    } catch {
      return; // 못 받으면 깨진 채로 둬요. 다시 들어오면 새 주소예요
    }
    const isLocal = (url: string | null | undefined) => url?.startsWith("blob:");
    qc.setQueryData<Letter>(key, (old) => old?.letterId === before.letterId ? {
      ...old,
      photo: old.photo && fresh.photo && !isLocal(old.photo.url) ? { ...old.photo, url: fresh.photo.url } : old.photo,
      envelopeImageUrl: old.envelopeImageUrl && !isLocal(old.envelopeImageUrl) ? fresh.envelopeImageUrl : old.envelopeImageUrl,
      characterFaceUrl: old.characterFaceUrl === before.characterFaceUrl && !isLocal(old.characterFaceUrl) ? fresh.characterFaceUrl : old.characterFaceUrl,
    } : old);
  }, [milemapId, qc]);
}

/** 「다시 뽑기」: 지금과 다른 이름을 받아요. 서버에 바로 저장돼요. 봉인한 뒤에는 서버가 막지 않아서 여기서 막아요 */
export function useRerollNickname(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (letterId: number) => {
      if (qc.getQueryData<Letter>(queryKeys.letterDraft(milemapId))?.status === "SEALED") {
        throw new ApiError(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
      }
      return api.post(endpoints.letterNickname(letterId), undefined, nicknameSchema);
    },
    onSuccess: ({ senderNickname }) =>
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, senderNickname }),
  });
}

/** 초안을 못 받았을 때 안내. 닫힘 · 주인 · 없는 마일섬은 화면이 따로 처리해요 */
export function letterDraftErrorMessage(e: unknown) {
  if (isApiError(e, "MAILBOX_CLOSED")) return "편지를 받는 시간이 끝났어요";
  if (isApiError(e, "NETWORK_ERROR")) return "인터넷 연결을 확인해 주세요";
  return "편지지를 불러오지 못했어요";
}
