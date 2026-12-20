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
 * GET /api/milemaps/{milemapId} 마일섬 보기 (backend docs/milemap-api.md). 로그인 없이 주인 · 친구가 같이 써요.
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
  arrivedAt: z.string().nullish(), // 도착 전·구버전 응답에서는 없을 수 있어요
  openedAt: z.string().nullish(), // 최초 개봉 시각
  characterFaceUrl: z.string().nullish(), // 편지를 보낸 요정의 얼굴(짧게 유효한 S3 주소, 요청마다 새 주소). 누구에게나 내려가고, 기본 얼굴·구버전 응답은 없어요
});
export type MapPin = z.infer<typeof mapPinSchema>;

/** 이동 중: 출발했고 아직 도착 전. 섬이 아니라 기차에 실려 있어요 */
export const isInTransit = (pin: { departedAt?: string | null; arrivedAt?: string | null }) => !!pin.departedAt && !pin.arrivedAt;

/** 도착했지만 아직 안 연 편지. 지도에서 빛나요 */
export const isUnopened = (pin: { arrivedAt?: string | null; openedAt?: string | null }) => !!pin.arrivedAt && !pin.openedAt;

export const mileMapSchema = z.object({
  milemapId: z.string(),
  name: z.string(),
  status: mileMapStatusSchema,
  letterCount: z.number(),
  ownerSigunguCode: z.string(),
  pins: z.array(mapPinSchema),
  isOwner: z.boolean(),
  shareUrl: z.string().nullable(),
  /** 마일스톤(예전 이름 해금 점수, 백엔드 #80). 구서버 응답에는 없어서 optional 이에요. 없으면 프론트가 시·군 수로 대신 센다 */
  unlockScore: z.number().int().nonnegative().optional(),
});
export type MileMap= z.infer<typeof mileMapSchema>;
