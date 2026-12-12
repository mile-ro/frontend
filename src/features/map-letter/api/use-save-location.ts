"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";

/**
 * A07 고른 출발 지역 저장 (PATCH /api/letters/{id} { sigunguCode }, 204).
 * 서버로는 시군구 코드 5자리만 보내요(좌표 · 주소 없음). 틀린 코드면 400 INVALID_REGION (마일섬 만들기와 달리 편지는 이 이름이에요. RegionPicker 가 늘 올바른 5자리를 줘서 거의 안 나요).
 * 저장되면 초안 캐시도 바꿔서 뒤로 왔다 다시 와도 고른 지역이 그대로예요.
 */
export function useSaveLocation(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ letterId, code }: { letterId: number; code: string }) =>
      api.patch(endpoints.letter(letterId), { sigunguCode: code }),
    onSuccess: (_, { code }) =>
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, departureSigunguCode: code }),
  });
}
