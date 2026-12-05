import { z } from "zod";

/** 본문 최대 글자 수 (backend 400 CONTENT_TOO_LONG) */
export const LETTER_MAX_LENGTH = 1000;

/** POST /api/letters 201 새 초안 · 200 쓰던 초안. 닉네임은 서버가 풀(25개)에서 뽑아 줘요 */
export const letterDraftSchema = z.object({
  letterId: z.number(),
  senderNickname: z.string(),
});

/** POST /api/letters/{id}/nickname 다시 뽑기 (바로 저장돼요) */
export const nicknameSchema = z.object({ senderNickname: z.string() });

const photoLayoutSchema = z.object({ x: z.number(), y: z.number(), scale: z.number() });

/**
 * GET /api/letters/{id} 편지 하나 보기. 쓰던 편지 이어 쓰기(C02) · 봉인 확인 요약(A08)에서 써요.
 * 본문 · 사진은 쓴 사람(또는 도착 뒤 받는 사람)에게만 와요. 그 밖에는 null
 */
export const letterSchema = z.object({
  letterId: z.number(),
  senderNickname: z.string(),
  envelopeDesign: z.string().nullable(),
  envelopeDecoration: z.unknown().nullable(),
  envelopeImageUrl: z.string().nullable(),
  content: z.string().nullable(),
  photo: z.object({ url: z.string(), layout: photoLayoutSchema.nullable() }).nullable(),
  departureSigunguCode: z.string().nullable(),
  status: z.string(), // DRAFT · SEALED
  sealedAt: z.string().nullable(),
});
export type Letter = z.infer<typeof letterSchema>;
