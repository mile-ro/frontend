"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api, isApiError } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";

/** 보내는 사람 닉네임 최대 글자 수 */
export const NICKNAME_MAX = 10;

/** 입력칸 값 다듬기: 붙여넣은 탭 같은 제어문자를 빼고 최대 글자 수까지 (서버는 제어문자를 INVALID_NICKNAME 으로 거절해요) */
export const cleanNickname = (v: string) => v.replace(/\p{Cc}/gu, "").slice(0, NICKNAME_MAX);

/**
 * B 닉네임 정하기: 직접 적은 이름 저장 (PATCH /api/letters/{id} { senderNickname }, 204).
 * 「다음」을 누를 때 이름이 바뀌었으면 한 번 보내요. 랜덤 뽑기는 useRerollNickname(서버가 뽑고 바로 저장)이에요.
 * 서버는 앞뒤 공백을 빼고 1~10자로 저장해요(backend#74)
 */
/** 닉네임 저장 실패 안내. 서버 오류 코드(backend#74)에 맞춘 문구, 그 밖에는 null */
export function nicknameErrorMessage(e: unknown): string | null {
  if (isApiError(e, "NICKNAME_TOO_LONG")) return `닉네임은 ${NICKNAME_MAX}자까지 적어 주세요`;
  if (isApiError(e, "NICKNAME_REQUIRED")) return "닉네임을 적어 주세요";
  if (isApiError(e, "INVALID_NICKNAME")) return "닉네임에 쓸 수 없는 글자가 있어요";
  return null;
}

export function useSaveNickname(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ letterId, nickname }: { letterId: number; nickname: string }) =>
      api.patch(endpoints.letter(letterId), { senderNickname: nickname }),
    onSuccess: (_, { nickname }) =>
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, senderNickname: nickname }),
  });
}
