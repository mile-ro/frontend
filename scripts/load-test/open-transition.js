// #198 0시 오픈 화면 전환. 주인 N명이 SPREAD 초 안에 /map 에서 /map/open 으로 넘어갈 때 받는 것을 그대로 받는다.
// 준비: owners-seed.js 결과(owners.txt) + record-open-transition.mjs 결과(transition.json), 마일섬 opens_at 이 지난 상태.
//   k6 run -e BASE=https://lt.internal -e USERS=500 -e SPREAD=6 open-transition.js
// 1명 = 마일섬 재조회(주인 쿠키) → 화면 데이터(RSC) → JS 파일(동시 6개) → /api/me
// transition_ms = 재조회부터 마지막 파일까지. 3D 그리기 · 렌더링은 포함하지 않는다.
// 한계: 정적 파일 전달 시험이다. 브라우저의 HTTP/2 다중화와 실제 재조회 타이밍(0~3초 흩뿌림 + 3초 간격)은 SPREAD 로만 흉내 낸다.
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";
import { SharedArray } from "k6/data";

const BASE = __ENV.BASE;
if (BASE !== "https://lt.internal") throw new Error("BASE 는 https://lt.internal 만 허용");
const USERS = Number(__ENV.USERS || 500);
const SPREAD = Number(__ENV.SPREAD || 6);
const OFFSET = Number(__ENV.OFFSET || 0); // owners.txt 에서 몇 번째 주인부터 쓸지

const owners = new SharedArray("owners", () => open("./owners.txt").split("\n").filter((l) => l.startsWith("OWNER ")).map((l) => l.split(" ")));
const rec = JSON.parse(open("./transition.json")).requests;
const rsc = rec.find((r) => r.rsc);
const statics = rec.filter((r) => r.path.startsWith("/_next/static/")).map((r) => r.path);
// Next 는 _rsc 값을 요청 헤더(라우터 상태 등)의 해시로 검사해서, 다르면 307 로 돌려보낸다. 브라우저가 보낸 헤더를 그대로 쓴다
const rscHeaders = Object.fromEntries(Object.entries((rsc && rsc.headers) || {}).filter(([k]) => /^(rsc|next-|accept$)/i.test(k)));
if (!rsc || !statics.length) throw new Error("transition.json 에 RSC · 정적 파일이 없어요");
if (owners.length < OFFSET + USERS) throw new Error(`주인이 모자라요: ${owners.length} < ${OFFSET + USERS}`);

export const options = {
  scenarios: { open: { executor: "per-vu-iterations", vus: USERS, iterations: 1, maxDuration: "2m" } },
  batchPerHost: 6,
  maxRedirects: 0,
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    transition_ms: ["p(95)<3000"],
    transition_dropped: ["rate==0"],
    // ABORT=0 이면 끝까지 잰다(한계 찾기). 서버 보호는 바깥에서 메모리를 보고 끊는다
    http_req_failed: [{ threshold: "rate<0.05", abortOnFail: __ENV.ABORT !== "0", delayAbortEval: "5s" }],
    checks: ["rate>0.99"],
  },
};

const took = new Trend("transition_ms", true);
const dropped = new Rate("transition_dropped");
// ENC=identity 로 압축 없이 받아 병목이 Next 의 실시간 압축인지 가른다(원인 확인용)
const H = { "Accept-Encoding": __ENV.ENC || "gzip, deflate, br", "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) k6-open" };

export default function () {
  const [, sess, mapId] = owners[OFFSET + __VU - 1];
  const h = { ...H, Cookie: `session=${sess}` };
  const p = (name) => ({ headers: h, timeout: "15s", tags: { name } });
  sleep(Math.random() * SPREAD);
  const t0 = Date.now();
  const m = http.get(`${BASE}/api/milemaps/${mapId}`, p("api_map"));
  const okMap = check(m, { "map READY_TO_OPEN": (r) => r.status === 200 && r.json("status") === "READY_TO_OPEN" });
  const r = http.get(`${BASE}${rsc.path}`, { ...p("rsc"), headers: { ...h, ...rscHeaders } });
  const okRsc = check(r, { "rsc 200": (x) => x.status === 200 });
  const res = http.batch(statics.map((s) => ["GET", `${BASE}${s}`, null, p("static")]));
  const okStatic = check(res, { "static 모두 200": (xs) => xs.every((x) => x.status === 200) });
  const me = http.get(`${BASE}/api/me`, p("api_me"));
  const okMe = check(me, { "me 200": (x) => x.status === 200 });
  const ok = okMap && okRsc && okStatic && okMe;
  dropped.add(!ok);
  if (ok) took.add(Date.now() - t0);
}
