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

/** 사진 위치 · 확대. 뜻은 lib/photo-layout.ts 에 있어요 */
const photoLayoutSchema = z.object({ x: z.number(), y: z.number(), scale: z.number() });
export type PhotoLayout = z.infer<typeof photoLayoutSchema>;

/** POST /api/letters/{id}/photo/upload-url 사진 · 누끼 올릴 주소 받기 (60초 유효). 응답 이름은 `key` (backend#51, 12/5 확정) */
export const photoUploadUrlSchema = z.object({ uploadUrl: z.string(), key: z.string() });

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
  characterFaceUrl: z.string().nullish(),
  content: z.string().nullable(),
  photo: z.object({ url: z.string().nullable(), layout: photoLayoutSchema.nullable() }).nullable(), // url 은 S3 주소를 못 만들면 null
  departureSigunguCode: z.string().nullable(),
  status: z.string(), // DRAFT · SEALED
  sealedAt: z.string().nullable(),
});
export type Letter = z.infer<typeof letterSchema>;

/**
 * POST /api/letters/{id}/open 받은 편지 열기 (12/25 0시 이후, 주인만). 다시 열어도 같은 값이에요.
 * hanmadi 는 크리스마스 편지에서 늘 null 이라 받지 않아요
 */
export const openedLetterSchema = z.object({
  senderNickname: z.string(),
  recipientName: z.string(), // 마일섬 주인 이름
  envelopeDesign: z.string().nullable(),
  envelopeImageUrl: z.string().nullable(),
  characterFaceUrl: z.string().nullish(),
  content: z.string().nullable(),
  // 사진 키가 잘못 저장돼 있으면 서버가 url 을 null 로 줘요 (backend PhotoReadUrls.urlOrNull)
  photo: z.object({ url: z.string().nullable(), layout: photoLayoutSchema.nullable() }).nullable(),
  departureSigunguCode: z.string().nullable(),
  arrivalSigunguCode: z.string().nullable(),
  departedAt: z.string().nullable(),
  arrivedAt: z.string().nullable(),
});
export type OpenedLetter = z.infer<typeof openedLetterSchema>;
