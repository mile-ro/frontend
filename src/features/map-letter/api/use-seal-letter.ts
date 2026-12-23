"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { SealResult } from "@/analytics/events";
import type { Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api, isApiError } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";

/** 크리스마스 편지는 shareUrl 이 늘 null 이라(카톡 · 공유 시트 없음) 모양만 확인해요 */
const sealSchema = z.object({ shareUrl: z.string().nullable() });

/**
 * A08 봉인하기 (POST /api/letters/{id}/seal). 딱 한 번 보내고, 봉인하면 고칠 수 없어요.
 * 이미 봉인된 편지(409 ALREADY_SEALED)는 앞서 보낸 요청이 성공한 것이라 성공으로 봐요.
 * 성공하면 초안 캐시도 SEALED 로 바꾸고, 마일섬을 다시 받게 해요(30초 안에 C01 로 가도 편지 수가 맞게).
 */
export function useSealLetter(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (letterId: number): Promise<SealResult> => {
      try {
        await api.post(endpoints.letterSeal(letterId), undefined, sealSchema);
        return "accepted";
      } catch (e) {
        if (!isApiError(e, "ALREADY_SEALED")) throw e;
        return "already_sealed";
      }
    },
    onSuccess: () => {
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, status: "SEALED" });
      void qc.invalidateQueries({ queryKey: queryKeys.milemap(milemapId) });
    },
  });
}

/** 전달(봉인) 실패 문구. 무엇이 안 됐는지와 다음 행동을 말해요 */
export function sealErrorMessage(e: unknown) {
  if (isApiError(e, "MISSING_FIELDS")) return "편지 내용과 출발 지역을 채워 주세요";
  if (isApiError(e, "NETWORK_ERROR")) return "인터넷 연결을 확인하고 다시 눌러 주세요";
  return "전달하지 못했어요. 봉투를 다시 눌러 주세요";
}
