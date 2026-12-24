"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { api, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import { holdToken } from "../lib/held-token";

const sessionSchema = z.object({ milemapId: z.string() });

/**
 * C10 관리 링크로 내 마일섬 열기: POST /api/milemaps/sessions { token } → 200 { milemapId } + 주인 세션 쿠키.
 * 성공하면 내 상태(me)를 다시 받게 해요. 실패는 isOpenFailure 로 「쓸 수 없는 링크」와 서버 오류를 나눠요.
 */
export function useOpenWithToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => api.post(endpoints.milemapSessions, { token }, sessionSchema),
    onSuccess: ({ milemapId }, token) => {
      holdToken(milemapId, token);
      return Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.me }),
        qc.invalidateQueries({ queryKey: ["milemap"] }), // 쿠키 없이 받아 둔 isOwner=false 지도를 버려요
      ]);
    },
  });
}

/** 404 INVALID_MANAGE_TOKEN(옛 링크·없는 링크) · 400(토큰 모양이 잘못됨) = 이 링크로는 열 수 없어요 */
export const isUnusableLink = (e: unknown) => isApiError(e) && (e.code === "INVALID_MANAGE_TOKEN" || e.status === 400);
