"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";

/** 보내는 사람 닉네임 최대 글자 수 */
export const NICKNAME_MAX = 10;

/**
 * B 닉네임 정하기: 직접 적은 이름 저장 (PATCH /api/letters/{id} { senderNickname }, 204).
 * 「다음」을 누를 때 이름이 바뀌었으면 한 번 보내요. 랜덤 뽑기는 useRerollNickname(서버가 뽑고 바로 저장)이에요.
 * 백엔드에 senderNickname 칸이 생기기 전까지는 서버가 이 칸을 무시할 수 있어요(mock 은 저장해요)
 */
export function useSaveNickname(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ letterId, nickname }: { letterId: number; nickname: string }) =>
      api.patch(endpoints.letter(letterId), { senderNickname: nickname }),
    onSuccess: (_, { nickname }) =>
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, senderNickname: nickname }),
  });
}
