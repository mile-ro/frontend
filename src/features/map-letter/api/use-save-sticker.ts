"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { photoUploadUrlSchema, type Letter } from "@/entities/letter/model";
import { PHOTO_DESIGN } from "@/seasons/christmas/objects";
import { endpoints } from "@/shared/api/endpoints";
import { api, isApiError, uploadToPresignedUrl } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";
import { retryOnce } from "../lib/retry-once";

/**
 * A03-b 「이 스티커에 담기」: 완성한 스티커 PNG 를 올리고 편지에 묶어요. 3단계:
 *   ① POST …/photo/upload-url { purpose: ENVELOPE_IMAGE } → 60초짜리 S3 주소   ② 그 주소로 PNG 를 직접 PUT
 *   ③ PATCH /api/letters/{id} { envelopeImageKey, envelopeDesign: PHOTO } 로 편지에 묶기
 * 스티커는 다 만든 뒤 「담기」를 누를 때만 올려요. 「다른 사진 고르기」로 바꿔도 안 쓰는 파일이 S3 에 쌓이지 않아요.
 */
export function useSaveSticker(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ letterId, sticker }: { letterId: number; sticker: Blob }) => {
      // PUT 이 403 이면 주소가 만료됐을 수 있어서(60초) 새 주소를 받아 한 번만 다시 올려요(사진 올리기와 같아요)
      const key = await retryOnce(async () => {
        const { uploadUrl, key } = await api.post(
          endpoints.letterPhotoUploadUrl(letterId),
          { purpose: "ENVELOPE_IMAGE", contentType: sticker.type, contentLength: sticker.size },
          photoUploadUrlSchema,
        );
        await uploadToPresignedUrl(uploadUrl, sticker);
        return key;
      }, (e) => isApiError(e, "UPLOAD_FAILED") && e.status === 403);
      // 오브제 값도 PHOTO 로 같이 저장해요. 서버는 스티커 키를 비울 수 없어서, 무엇을 보여 줄지는 이 값으로 정해요
      await api.patch(endpoints.letter(letterId), { envelopeImageKey: key, envelopeDesign: PHOTO_DESIGN });
      return URL.createObjectURL(sticker);
    },
    onSuccess: (url) => {
      const key = queryKeys.letterDraft(milemapId);
      const before = qc.getQueryData<Letter>(key)?.envelopeImageUrl;
      qc.setQueryData<Letter>(key, (old) => old && { ...old, envelopeImageUrl: url, envelopeDesign: PHOTO_DESIGN });
      if (before?.startsWith("blob:")) URL.revokeObjectURL(before);
    },
  });
}
