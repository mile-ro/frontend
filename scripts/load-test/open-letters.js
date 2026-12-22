// #199 0시 편지 개봉. POST /api/letters/{id}/open 을 주인 N명이 동시에 보낸다. 임시 서버 전용.
// 준비: owners-seed.js 결과(owners.txt), 편지 도착 시각(arrived_at)이 지난 상태.
//   (가) 첫 편지 몰림: k6 run -e BASE=https://lt.internal -e USERS=2000 -e SPREAD=6 -e LETTER=0 open-letters.js
//   (나) 차례로 읽기: k6 run -e BASE=https://lt.internal -e USERS=2000 -e SPREAD=6 -e MODE=seq -e READ_S=8 open-letters.js
// 실제 앱처럼 한 통에 요청 1번, 실패해도 자동 재시도하지 않는다. 사진 없는 편지만 쓴다(사진 주소 발급 · 다운로드 제외).
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend, Counter } from "k6/metrics";
import { SharedArray } from "k6/data";

const BASE = __ENV.BASE;
if (BASE !== "https://lt.internal") throw new Error("BASE 는 https://lt.internal 만 허용");
const USERS = Number(__ENV.USERS || 300);
const SPREAD = Number(__ENV.SPREAD || 6);
const OFFSET = Number(__ENV.OFFSET || 0);
const LETTER = Number(__ENV.LETTER || 0); // (가) 몇 번째 편지를 열지. 단계마다 안 연 편지를 쓴다
const SEQ = __ENV.MODE === "seq";
const READ_S = Number(__ENV.READ_S || 8); // (나) 한 통 읽는 시간(초, ±50% 흔들림)

const owners = new SharedArray("owners", () => open("./owners.txt").split("\n").filter((l) => l.startsWith("OWNER ")).map((l) => l.split(" ")));
if (owners.length < OFFSET + USERS) throw new Error(`주인이 모자라요: ${owners.length} < ${OFFSET + USERS}`);

export const options = {
  scenarios: { open: { executor: "per-vu-iterations", vus: USERS, iterations: 1, maxDuration: SEQ ? "3m" : "1m" } },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    open_failed: ["rate<0.01"],
    open_5xx: ["rate<0.05"],
    open_ms: ["p(95)<1000"],
    http_req_failed: [{ threshold: "rate<0.2", abortOnFail: true, delayAbortEval: "5s" }],
  },
};

const ms = new Trend("open_ms", true);
const failed = new Rate("open_failed");
const s5xx = new Rate("open_5xx");
const timeouts = new Counter("open_timeout");

function openOne(sess, id) {
  const r = http.post(`${BASE}/api/letters/${id}/open`, null, { headers: { Cookie: `session=${sess}` }, timeout: "15s", tags: { name: "open" } });
  const ok = check(r, { "open 200 + 본문": (x) => x.status === 200 && typeof x.body === "string" && x.body.includes("content") });
  failed.add(!ok);
  s5xx.add(r.status >= 500 || r.status === 0);
  if (r.status === 0) timeouts.add(1);
  if (ok) ms.add(r.timings.duration);
}

export default function () {
  const [, sess, , ids] = owners[OFFSET + __VU - 1];
  const list = ids.split(",");
  // WARM=1: 실제 브라우저는 0시 재조회 · 화면 전환으로 이미 연결이 열려 있다. 먼저 연결을 열어 두고 TLS 연결 비용을 개봉 시간에서 뺀다
  if (__ENV.WARM === "1") http.get(`${BASE}/api/me`, { headers: { Cookie: `session=${sess}` }, tags: { name: "warm" } }) && sleep(10);
  sleep(Math.random() * SPREAD);
  if (!SEQ) return openOne(sess, list[LETTER]);
  for (const id of list) {
    openOne(sess, id);
    sleep(READ_S * (0.5 + Math.random()));
  }
}
