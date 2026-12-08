"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DEFAULT_PHOTO_LAYOUT } from "@/entities/letter/lib/photo-layout";
import { photoUploadUrlSchema, type Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api, isApiError, uploadToPresignedUrl } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";
import { ImageReadError, resizeImage } from "../lib/resize-image";
import { retryOnce } from "../lib/retry-once";

/**
 * C02 편지 사진 (1장, 선택). 서버 순서 3단계:
 *   ① POST …/photo/upload-url → 60초짜리 S3 주소   ② 그 주소로 파일을 직접 PUT   ③ PATCH /api/letters/{id} { photoKey, photoLayout } 로 편지에 붙이기
 * 주소가 60초만 유효해서, 사진을 줄인 다음에 주소를 받아요.
 * 붙인 뒤에는 방금 고른 사진(브라우저 안 주소)을 바로 보여 줘요. 다시 들어오면 서버가 준 주소로 보여요.
 */
export function useLetterPhoto(milemapId: string) {
  const qc = useQueryClient();
  const setPhoto = (photo: Letter["photo"]) => {
    const key = queryKeys.letterDraft(milemapId);
    const before = qc.getQueryData<Letter>(key)?.photo?.url;
    qc.setQueryData<Letter>(key, (old) => old && { ...old, photo });
    if (before?.startsWith("blob:")) URL.revokeObjectURL(before); // 전에 고른 사진은 메모리에서 놓아줘요
  };

  const attach = useMutation({
    mutationFn: async ({ letterId, file }: { letterId: number; file: File }) => {
      const blob = await resizeImage(file);
      // PUT 이 403 이면 주소가 만료됐을 수 있어서(60초) 새 주소를 받아 한 번만 다시 올려요
      const key = await retryOnce(async () => {
        const { uploadUrl, key } = await api.post(
          endpoints.letterPhotoUploadUrl(letterId),
          { purpose: "LETTER_PHOTO", contentType: blob.type, contentLength: blob.size },
          photoUploadUrlSchema,
        );
        await uploadToPresignedUrl(uploadUrl, blob);
        return key;
      }, (e) => isApiError(e, "UPLOAD_FAILED") && e.status === 403);
      await api.patch(endpoints.letter(letterId), { photoKey: key, photoLayout: DEFAULT_PHOTO_LAYOUT });
      return URL.createObjectURL(blob);
    },
    onSuccess: (url) => setPhoto({ url, layout: DEFAULT_PHOTO_LAYOUT }),
  });

  const remove = useMutation({
    mutationFn: (letterId: number) => api.delete(endpoints.letterPhoto(letterId)),
    onSuccess: () => setPhoto(null),
  });

  return { attach, remove };
}

export function letterPhotoErrorMessage(e: unknown) {
  if (e instanceof ImageReadError) return "이 사진은 열 수 없어요. 다른 사진을 골라 주세요";
  if (isApiError(e, "NETWORK_ERROR")) return "인터넷 연결을 확인해 주세요";
  if (isApiError(e, "PHOTO_TOO_LARGE")) return "사진이 너무 커요. 5MB 이하 사진을 골라 주세요";
  if (isApiError(e, "UNSUPPORTED_CONTENT_TYPE")) return "이 사진 형식은 올릴 수 없어요. JPG · PNG · WebP 사진을 골라 주세요";
  if (isApiError(e, "INVALID_CONTENT_LENGTH")) return "사진 크기를 확인하지 못했어요. 다른 사진을 골라 주세요";
  if (isApiError(e, "PHOTO_NOT_UPLOADED")) return "사진이 올라가지 않았어요. 다시 골라 주세요";
  if (isApiError(e, "PHOTO_MISMATCH")) return "올린 사진을 확인하지 못했어요. 다시 골라 주세요";
  return "사진을 붙이지 못했어요. 다시 골라 주세요";
}
