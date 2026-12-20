import { rmSync } from "node:fs";

/** 이전 실행의 결과(rows.jsonl · 증거)를 지우고 시작해요 */
export default function globalSetup() {
  rmSync("e2e-smoke-results", { recursive: true, force: true });
}
