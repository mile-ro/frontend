import { z } from "zod";

/** GET /api/me. 마일섬 내용은 「마일섬 보기」에서 받아요 */
export const meSchema = z.object({
  milemapId: z.string().nullable(), // 만든 마일섬이 없으면 null
  milemapName: z.string().nullable().optional(), // 내 마일섬 이름(「00님의 마일섬」의 00)
  draftLetterId: z.number().nullable().optional(), // 쓰던 편지 초안
});
export type Me = z.infer<typeof meSchema>;
