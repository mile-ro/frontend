"use client";

import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { holdToken } from "../lib/held-token";
import { extractManageToken } from "../lib/manage-token";

const renewedSchema = z.object({ manageUrl: z.string() });

/**
 * C03-n 관리 링크 새로 받기: POST /api/milemaps/{id}/manage-link → 201 { manageUrl }.
 * 누른 순간 옛 링크는 바로 막혀요. 새 링크 원본은 이 응답에서만 볼 수 있어서 호출한 쪽이 시트(C00)에 바로 보여 줘요.
 */
export function useRenewManageLink(milemapId: string) {
  return useMutation({
    mutationFn: () => api.post(endpoints.manageLink(milemapId), undefined, renewedSchema),
    onSuccess: ({ manageUrl }) => { // 들고 있던 옛 토큰은 이제 막혀서 새 것으로 바꿔요
      const fresh = extractManageToken(manageUrl);
      if (fresh.ok) holdToken(milemapId, fresh.token);
    },
  });
}
