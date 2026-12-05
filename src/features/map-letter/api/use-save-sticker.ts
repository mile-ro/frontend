"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { photoUploadUrlSchema, type Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api, uploadToPresignedUrl } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";

/**
 * A03-b 「이 스티커에 담기」: 완성한 스티커 PNG 를 올리고 편지에 묶어요. 3단계:
 *   ① POST …/photo/upload-url { purpose: ENVELOPE_IMAGE } → 60초짜리 S3 주소   ② 그 주소로 PNG 를 직접 PUT
 *   ③ PATCH /api/letters/{id} { envelopeImageKey } 로 편지에 묶기 (C02 사진과 달리 붙이기 API 대신 PATCH 예요)
 * 스티커는 다 만든 뒤 「담기」를 누를 때만 올려요. 「다른 사진 고르기」로 바꿔도 안 쓰는 파일이 S3 에 쌓이지 않아요.
 */
export function useSaveSticker(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ letterId, sticker }: { letterId: number; sticker: Blob }) => {
      const { uploadUrl, photoKey } = await api.post(
        endpoints.letterPhotoUploadUrl(letterId),
        { purpose: "ENVELOPE_IMAGE", contentType: sticker.type, contentLength: sticker.size },
        photoUploadUrlSchema,
      );
      await uploadToPresignedUrl(uploadUrl, sticker);
      await api.patch(endpoints.letter(letterId), { envelopeImageKey: photoKey });
      return URL.createObjectURL(sticker);
    },
    onSuccess: (url) => {
      const key = queryKeys.letterDraft(milemapId);
      const before = qc.getQueryData<Letter>(key)?.envelopeImageUrl;
      qc.setQueryData<Letter>(key, (old) => old && { ...old, envelopeImageUrl: url });
      if (before?.startsWith("blob:")) URL.revokeObjectURL(before);
    },
  });
}
