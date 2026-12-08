#!/usr/bin/env node
/**
 * 시군구 좌표의 단일 출처는 backend 레포의 src/main/resources/sigungu.csv 예요.
 * 배송 시간 계산(백엔드)과 지도 표시(프론트)가 같은 좌표를 쓰도록 여기서 JSON 으로 복사해요.
 *   npm run sync:sigungu            # backend dev 브랜치에서 받기
 *   npm run sync:sigungu -- ./path/to/sigungu.csv
 */
import { readFile, writeFile } from "node:fs/promises";

const SOURCE = "https://raw.githubusercontent.com/pr-obably-fine/backend/dev/src/main/resources/sigungu.csv";
const OUT = new URL("../src/entities/sigungu/sigungu.json", import.meta.url);

const MIN_ROWS = 200; // 지금 256개. 404 본문이나 빈 파일이면 여기서 걸러요

const arg = process.argv[2];
let csv;
if (arg) {
  csv = await readFile(arg, "utf8");
} else {
  const res = await fetch(SOURCE, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`sigungu.csv 를 받지 못했어요: HTTP ${res.status}`);
  csv = await res.text();
}

const rows = csv
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .filter(Boolean)
  .map((line) => {
    const [code, name, latitude, longitude] = line.split(",");
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!/^\d{5}$/.test(code) || !name || !Number.isFinite(lat) || !Number.isFinite(lng) || latitude === "" || longitude === "") {
      throw new Error(`잘못된 시군구 줄: ${line}`);
    }
    return { code, name, latitude: lat, longitude: lng };
  });

if (rows.length < MIN_ROWS) throw new Error(`시군구가 ${rows.length}개뿐이에요(최소 ${MIN_ROWS}). sigungu.json 은 그대로 둬요`);
if (new Set(rows.map((r) => r.code)).size !== rows.length) throw new Error("시군구 코드가 겹쳐요");

await writeFile(OUT, JSON.stringify(rows) + "\n");
console.log(`sigungu.json: ${rows.length}개`);
