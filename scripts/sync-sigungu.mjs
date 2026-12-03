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

const arg = process.argv[2];
const csv = arg ? await readFile(arg, "utf8") : await (await fetch(SOURCE)).text();

const rows = csv
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .filter(Boolean)
  .map((line) => {
    const [code, name, latitude, longitude] = line.split(",");
    if (!/^\d{5}$/.test(code)) throw new Error(`잘못된 시군구 코드: ${line}`);
    return { code, name, latitude: Number(latitude), longitude: Number(longitude) };
  });

await writeFile(OUT, JSON.stringify(rows) + "\n");
console.log(`sigungu.json: ${rows.length}개`);
