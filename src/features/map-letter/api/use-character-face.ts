"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { photoUploadUrlSchema, type Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api, isApiError, uploadToPresignedUrl } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";
import { retryOnce } from "../lib/retry-once";

export function useCharacterFace(milemapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ letterId, face }: { letterId: number; face: Blob | null }) => {
      if (!face) {
        await api.delete(endpoints.letterCharacterFace(letterId));
        return null;
      }
      const characterFaceKey = await retryOnce(async () => {
        const { uploadUrl, key } = await api.post(
          endpoints.letterPhotoUploadUrl(letterId),
          { purpose: "CHARACTER_FACE", contentType: face.type, contentLength: face.size },
          photoUploadUrlSchema,
        );
        await uploadToPresignedUrl(uploadUrl, face);
        return key;
      }, (e) => isApiError(e, "UPLOAD_FAILED") && e.status === 403);
      await api.patch(endpoints.letter(letterId), { characterFaceKey });
      return face;
    },
    onSuccess: (face, { letterId }) => {
      const key = queryKeys.letterDraft(milemapId);
      const draft = qc.getQueryData<Letter>(key);
      if (draft?.letterId !== letterId) return;
      qc.setQueryData<Letter>(key, { ...draft, characterFaceUrl: face ? URL.createObjectURL(face) : null });
      if (draft.characterFaceUrl?.startsWith("blob:")) URL.revokeObjectURL(draft.characterFaceUrl);
    },
  });
}
