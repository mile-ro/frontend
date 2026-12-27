"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { letterDraftSchema } from "@/entities/letter/model";
import type { MiloOutfitCode } from "@/seasons/christmas/objects";
import { api, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

/** 이 섬에 쓸 초안. 이미 보낸 섬이면 sent (서버는 한 사람이 같은 섬에 한 통만 받아요: ALREADY_WROTE) */
export type PresomaDraft = { letterId: number; sent: false } | { letterId: null; sent: true };

const draftKey = (milemapId: string) => ["presoma", "draft", milemapId] as const;

/**
 * 봉투를 누를 때 불러요. POST /api/letters 는 쓰던 초안이 있으면 그 초안을 돌려줘서 여러 번 불러도 괜찮아요.
 * 보낸 뒤에는 캐시가 sent 라 다시 묻지 않아요
 */
export function fetchPresomaDraft(qc: QueryClient, milemapId: string) {
  return qc.fetchQuery({
    queryKey: draftKey(milemapId),
    staleTime: Infinity,
    queryFn: async (): Promise<PresomaDraft> => {
      try {
        const { letterId } = await api.post(endpoints.letters, { milemapId }, letterDraftSchema);
        return { letterId, sent: false };
      } catch (e) {
        if (isApiError(e, "ALREADY_WROTE")) return { letterId: null, sent: true };
        throw e;
      }
    },
  });
}

/** 본문 · 편지지 · From. · 출발 지역을 한 번에 저장하고 봉인해요. 봉인하면 고칠 수 없어요 */
export function useSendPresomaLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { milemapId: string; letterId: number; content: string; paper: MiloOutfitCode; nickname: string; sigunguCode: string }) => {
      await api.patch(endpoints.letter(v.letterId), {
        content: v.content.trim(),
        envelopeDesign: v.paper,
        senderNickname: v.nickname,
        sigunguCode: v.sigunguCode,
      });
      try {
        await api.post(endpoints.letterSeal(v.letterId));
      } catch (e) {
        if (!isApiError(e, "ALREADY_SEALED")) throw e; // 앞서 보낸 요청이 이미 봉인했어요
      }
    },
    onSuccess: (_, v) => {
      qc.setQueryData<PresomaDraft>(draftKey(v.milemapId), { letterId: null, sent: true });
      void qc.invalidateQueries({ queryKey: queryKeys.milemap(v.milemapId) });
    },
  });
}

/** 보내기 실패 문구. 무엇이 안 됐는지와 다음 행동 */
export function sendErrorMessage(e: unknown) {
  if (isApiError(e, "ALREADY_WROTE") || isApiError(e, "ALREADY_SEALED")) return "이미 편지를 보냈어요";
  if (isApiError(e, "MAILBOX_CLOSED")) return "편지가 열려서 이제 쓸 수 없어요";
  if (isApiError(e, "NO_SESSION")) return "이 기기에서 내 캐릭터를 찾지 못했어요. 관리 링크로 다시 열어 주세요";
  return "보내지 못했어요. 다시 눌러 주세요";
}
