// F2: 12/25 0시 직후, 기다리던 화면들이 마일섬을 다시 부르는 부하. dev 전용(운영 주소는 막혀 있어요).
//   k6 run -e BASE=https://dev.hanmadi.link -e MAP=<public id> -e USERS=300 [-e HOST_IP=<dev 사설 IP> -e ALLOWED_HOST_IP=<같은 값>] scripts/load-test/f2-reopen.js
// 화면 코드(entities/christmas-map/lib/countdown.ts useRefetchAtOpen)와 같게:
//  - 첫 요청은 0~3초 사이에 흩어져요(JITTER_MS)
//  - 이후 3초마다 최대 20번 다시 불러요(RETRY_MS, MAX_RETRY). 앞 요청이 안 끝났으면 취소하고 새로 보내요 → 요청 시간 제한 3초
//  - 바꾸기 전 값(1500/40/2000)은 -e RETRY_MS=1500 -e MAX_RETRY=40 -e JITTER_MS=2000 으로 재현해요
// dev 는 12/25 전이라 응답이 늘 COLLECTING 이에요. 그래서 "열리는 순간"이 아니라 재조회 부하만 재현해요(40번을 다 채우는 쪽 = 최악 가정).
// /api/me 는 이 재조회에 안 들어 있어서(invalidateQueries 가 마일섬 키만 건드려요) 보내지 않아요.
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const BASE = __ENV.BASE || "";
const MAP = __ENV.MAP || "";
const USERS = Number(__ENV.USERS || 300);
const HOST_IP = __ENV.HOST_IP || "";
// 운영 도메인은 환경변수로 허용 목록에 넣어도 거부하고, 이름 대신 IP 를 지정(HOST_IP)할 때는 사설 대역만 받는다(운영 공인 IP 차단)
if (/milero\.kr/i.test(BASE + "," + (__ENV.ALLOWED_BASE || ""))) throw new Error("운영 도메인에는 부하를 보내지 않아요");
if (__ENV.HOST_IP && !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(__ENV.HOST_IP)) throw new Error("HOST_IP 는 사설 IP 만 허용해요: " + __ENV.HOST_IP);
const OK_BASE = ["https://dev.hanmadi.link", "http://localhost:3000", ...(__ENV.ALLOWED_BASE || "").split(",").filter(Boolean)]; // 임시 시험 서버 이름은 실행할 때 따로 넘겨요
if (!OK_BASE.includes(BASE) || !MAP) throw new Error("BASE 는 dev 주소만, MAP 은 필수예요: " + BASE);
const ALLOWED_HOST_IP = (__ENV.ALLOWED_HOST_IP || "").split(",").filter(Boolean); // dev 사설 IP 는 레포에 적지 않고 실행할 때 따로 넘겨요
if (HOST_IP && !ALLOWED_HOST_IP.includes(HOST_IP)) throw new Error("허용되지 않은 HOST_IP: " + HOST_IP);

const RETRY_MS = Number(__ENV.RETRY_MS || 3000), MAX_RETRY = Number(__ENV.MAX_RETRY || 20), JITTER_MS = Number(__ENV.JITTER_MS || 3000);

const timedOut = new Rate("f2_timed_out"); // 제한 시간(RETRY_MS) 안에 답이 없어 끊은 요청
const serverErr = new Rate("f2_5xx");
const unexpected = new Rate("f2_unexpected"); // 200 이 아닌 응답(429 · 4xx · 3xx · 5xx). 시간 초과(status 0)는 f2_timed_out 이 센다
const okMs = new Trend("f2_ok_ms", true); // 제한 시간 안에 끝난 요청의 시간
const firstOk = new Trend("f2_first_ok_ms", true); // 시작부터 첫 정상 응답까지(다시 부르기 포함)
const reqs = new Counter("f2_requests");

export const options = {
  scenarios: { f2: { executor: "per-vu-iterations", vus: USERS, iterations: 1, maxDuration: "120s", gracefulStop: "10s" } },
  hosts: HOST_IP ? { "dev.hanmadi.link": HOST_IP } : {},
  discardResponseBodies: false,
  noConnectionReuse: false,
  thresholds: {
    f2_5xx: [{ threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "10s" }],
    f2_timed_out: ["rate<0.05"],
    f2_unexpected: ["rate<0.01"], // 과부하로 429 등이 오면 성공 응답만 재는 지연 지표가 좋아 보여도 실패로 처리
    checks: ["rate>0.99"],
    f2_ok_ms: ["p(95)<1000"],
    f2_first_ok_ms: ["p(99)<10000"],
  },
};

export default function reopen() {
  const t0 = Date.now();
  sleep(Math.random() * (JITTER_MS / 1000));
  let got = false;
  for (let i = 0; i <= MAX_RETRY; i++) {
    const tick = Date.now();
    const res = http.get(`${BASE}/api/milemaps/${MAP}`, { timeout: `${RETRY_MS}ms`, redirects: 0, responseCallback: http.expectedStatuses(200) });
    reqs.add(1);
    const to = res.status === 0;
    timedOut.add(to);
    serverErr.add(res.status >= 500);
    unexpected.add(!to && res.status !== 200);
    if (!to && res.status === 200) {
      okMs.add(res.timings.duration);
      if (!got) { got = true; firstOk.add(Date.now() - t0); }
      check(res, { "내용에 id": (r) => String(r.body).includes(MAP) });
    }
    const wait = RETRY_MS - (Date.now() - tick);
    if (i < MAX_RETRY && wait > 0) sleep(wait / 1000);
  }
}
