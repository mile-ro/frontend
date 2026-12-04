import { z } from "zod";

/** GET /api/me. 마일맵 내용은 「마일맵 보기」에서 받아요 */
export const meSchema = z.object({
  milemapId: z.string().nullable(), // 만든 마일맵이 없으면 null
  draftLetterId: z.number().nullable().optional(), // 쓰던 편지 초안
});
export type Me = z.infer<typeof meSchema>;
