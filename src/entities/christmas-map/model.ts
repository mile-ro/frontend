import { z } from "zod";

/** POST /api/milemaps 201. manageUrl 원본은 이 응답에서 한 번만 와요 */
export const createdMapSchema = z.object({
  milemapId: z.string(),
  name: z.string(),
  shareUrl: z.string(),
  manageUrl: z.string(),
});
export type CreatedMap = z.infer<typeof createdMapSchema>;

/**
 * GET /api/milemaps/{milemapId} 마일맵 보기 (backend docs/milemap-api.md). 로그인 없이 주인 · 친구가 같이 써요.
 * - 친구(쿠키 없음 · 쿠키를 잃은 주인 포함): isOwner=false, shareUrl=null, pins[].letterId=null
 * - pins · letterCount 에는 봉인된 편지만 들어 있어요
 */
export const mileMapStatusSchema = z.enum(["COLLECTING", "READY_TO_OPEN", "OPENED", "CLOSED"]);
export type MileMapStatus = z.infer<typeof mileMapStatusSchema>;

export const mapPinSchema = z.object({
  letterId: z.number().nullable(), // 주인일 때만 (12/25 편지 열기에 씀)
  senderNickname: z.string(),
  envelopeDesign: z.string().nullable(), // 오브제. 이름은 A03 에서 정해요
  envelopeImageUrl: z.string().nullable(), // 누끼 스티커 (짧게 유효한 S3 주소)
  departureSigunguCode: z.string().nullable(),
  departedAt: z.string().nullable(),
});
export type MapPin = z.infer<typeof mapPinSchema>;

export const mileMapSchema = z.object({
  milemapId: z.string(),
  name: z.string(),
  status: mileMapStatusSchema,
  letterCount: z.number(),
  ownerSigunguCode: z.string(),
  pins: z.array(mapPinSchema),
  isOwner: z.boolean(),
  shareUrl: z.string().nullable(),
});
export type MileMap = z.infer<typeof mileMapSchema>;
