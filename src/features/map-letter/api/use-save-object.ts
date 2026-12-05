"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";

/**
 * A03 고른 오브제 저장 (PATCH /api/letters/{id} { envelopeDesign }, 204).
 * 「○○에 담기」를 누를 때 한 번 보내요. 저장되면 초안 캐시도 바꿔서 뒤로 왔다 다시 와도 그대로예요.
 */
export function useSaveObject(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ letterId, code }: { letterId: number; code: string }) =>
      api.patch(endpoints.letter(letterId), { envelopeDesign: code }),
    onSuccess: (_, { code }) =>
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, envelopeDesign: code }),
  });
}
