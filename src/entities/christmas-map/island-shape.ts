/**
 * 마일섬 모양(three 없이). 3D 섬(island.ts)과 2D 대체 섬(FlatIsland)이 같이 써요.
 * - 해안선: Natural Earth 해안 (SMOOTH_PASSES 로 다듬을 수 있어요)
 * - 지역 기준점: 시군구 중심을 섬 평면 좌표로. 섬 밖이면 가장 가까운 해안 점
 * - 요정 자리: 기준점에서 시작해 같은 지역 요정은 황금각 나선으로 벌어져요
 */
import districts from "@/entities/sigungu/sigungu.json";
import coast from "./korea-coast.json";

/** 해안선을 몇 번 다듬을지. 0 = 원래 해안선 그대로(다듬으면 3D 윗면 가장자리가 울퉁불퉁해져요) */
const SMOOTH_PASSES = 0;
/** 한 지역에 여럿일 때 벌어지는 간격(섬 단위) */
export const ELF_GAP = 0.2;

/** 다듬은 점들(x, z)과 해안선 고리(점 번호). 섬 · 제주 · 울릉 등 고리마다 따로 */
export const islandShape = (() => {
  const verts = coast.vertices.map(([x, z]) => [x, z] as [number, number]);
  for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
    for (const ring of coast.coasts) {
      const next = ring.map((v, i) => {
        const a = verts[ring[(i - 1 + ring.length) % ring.length]], b = verts[ring[(i + 1) % ring.length]], c = verts[v];
        return [c[0] * 0.5 + (a[0] + b[0]) * 0.25, c[1] * 0.5 + (a[1] + b[1]) * 0.25] as [number, number];
      });
      ring.forEach((v, i) => { verts[v] = next[i]; });
    }
  }
  return { verts, rings: coast.coasts, indices: coast.indices };
})();

export function islandPoint(code: string) {
  const district = districts.find((d) => d.code === code);
  if (!district) return;
  // 동쪽 작은 섬은 폰에서 보이게 키워서 안쪽에 둬요
  if (district.name === "울릉군") return { x: 2.73, z: -2.45 };
  const x = (district.longitude - 127.65) * 1.48, z = (36 - district.latitude) * 1.84;
  // 작은 섬을 뺀 해안 지역도 땅 위 기준점이 있어야 해요
  let closest = coast.vertices[0], distance = Infinity;
  for (const vertex of coast.vertices) {
    const squared = (x - vertex[0]) ** 2 + (z - vertex[1]) ** 2;
    if (squared < distance) { closest = vertex; distance = squared; }
  }
  return { x: closest[0], z: closest[1] };
}

/** 요정 자리(x, z). codes 순서대로, 같은 지역은 나선으로 벌어져요 */
export function elfSpots(codes: string[]) {
  const orders = new Map<string, number>();
  return codes.map((code) => {
    const anchor = islandPoint(code) ?? { x: 0, z: 0 }, order = orders.get(code) ?? 0;
    orders.set(code, order + 1);
    const r = ELF_GAP * Math.sqrt(order), a = order * Math.PI * (3 - Math.sqrt(5));
    return { x: anchor.x + r * Math.cos(a), z: anchor.z + r * Math.sin(a) };
  });
}
