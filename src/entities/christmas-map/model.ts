import { z } from "zod";

/** POST /api/milemaps 201. manageUrl 원본은 이 응답에서 한 번만 와요 */
export const createdMapSchema = z.object({
  milemapId: z.string(),
  name: z.string(),
  shareUrl: z.string(),
  manageUrl: z.string(),
});
export type CreatedMap = z.infer<typeof createdMapSchema>;
