#!/usr/bin/env node
/**
 * 3D 섬의 구역 번호 판(256×384)을 미리 계산해 district-grid.json 으로 저장해요.
 * 브라우저에서 처음 지도를 열 때 98,304픽셀 × 시군구 검사로 1.5초(느린 폰은 수 초) 멈추던 계산이에요.
 *   npm run build:grid           # 만들어 저장
 *   npm run build:grid -- --check # 저장된 파일이 최신인지만 확인(다르면 종료 코드 1)
 * sigungu.json 이나 sigungu-polys.json 을 바꾸면(sync:sigungu 등) 다시 돌려요.
 * 계산식은 src/entities/christmas-map/island.ts 의 centers · shapes · districtAt 과 같아야 해요(--check 가 둘을 비교해요).
 */
import { readFile, writeFile } from "node:fs/promises";

const read = async (p) => JSON.parse(await readFile(new URL(p, import.meta.url), "utf8"));
const districts = await read("../src/entities/sigungu/sigungu.json");
const polygons = await read("../src/entities/sigungu/sigungu-polys.json");
const OUT = new URL("../src/entities/christmas-map/district-grid.json", import.meta.url);
const W = 256, H = 384;

const centers = districts.map((d) => ({
  x: d.name === "울릉군" ? 2.73 : (d.longitude - 127.65) * 1.48,
  z: d.name === "울릉군" ? -2.45 : (36 - d.latitude) * 1.84,
}));
const byCode = new Map(polygons.map((d) => [d.code, d]));
const shapes = districts.map((d) => {
  const polys = byCode.get(d.code)?.polys ?? [];
  const pts = polys.flatMap((poly) => poly.flat());
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return { polys, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
});

function inside(s, x, z) {
  if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) return false;
  let hit = false;
  for (const poly of s.polys) for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i], [xj, zj] = ring[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
    }
  }
  return hit;
}
function districtAt(x, z) {
  for (let i = 0; i < shapes.length; i++) if (shapes[i] && inside(shapes[i], x, z)) return i;
  let best = 0, distance = Infinity;
  centers.forEach((c, i) => {
    const d = (c.x - x) ** 2 + (c.z - z) ** 2;
    if (d < distance) { distance = d; best = i; }
  });
  return best;
}

// [번호, 연속 개수] 쌍을 한 줄로 이어 붙인 길이 부호화. 같은 번호가 이어지는 구간이 길어서 훨씬 작아져요.
const rle = [];
for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
  const id = districtAt(-4 + ((col + 0.5) * 8) / W, -6 + ((row + 0.5) * 12) / H);
  const n = rle.length;
  if (n && rle[n - 2] === id) rle[n - 1]++;
  else rle.push(id, 1);
}
const out = JSON.stringify({ codes: districts.map((d) => d.code), rle }) + "\n";

if (process.argv.includes("--check")) {
  const current = await readFile(OUT, "utf8").catch(() => "");
  if (current !== out) {
    console.error("district-grid.json 이 낡았어요. npm run build:grid 로 다시 만들어요.");
    process.exit(1);
  }
  console.log("district-grid.json 최신");
} else {
  await writeFile(OUT, out);
  console.log(`district-grid.json: ${rle.length / 2}구간, ${out.length}바이트`);
}
