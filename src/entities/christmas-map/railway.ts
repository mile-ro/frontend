import { z } from "zod";

/** 기찻길 점. 섬 좌표 [x, z]. 서버는 같은 범위(절댓값 10 이하)만 받는다. */
export type RailPoints = [number, number][];

const coord = z.number().finite().min(-10).max(10);

/** 서버 응답·요청 모양. 점 0개는 "아직 편집한 적 없음"(기본 경로 사용). */
export const railwaySchema = z.object({
  points: z.array(z.tuple([coord, coord])).refine(p => p.length === 0 || (p.length >= 4 && p.length <= 24), "점은 0개 또는 4~24개"),
});

/** 기본 기찻길: 경도·위도 웨이포인트를 섬 좌표로 바꾼 값. 편집 전 기본 경로. */
const WAYPOINTS: [number, number][] = [[128.35, 38.03], [128.65, 37.65], [128.91, 37.05], [128.96, 36.4],
  [128.8, 35.86], [128.56, 36.27], [128.53, 36.91], [128.26, 37.55]];

export const DEFAULT_RAIL: RailPoints = WAYPOINTS.map(([lon, lat]) => [
  Math.round((lon - 127.65) * 1.48 * 1000) / 1000,
  Math.round((36 - lat) * 1.84 * 1000) / 1000,
]);
