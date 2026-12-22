// F1. 스토리 링크로 한꺼번에 처음 들어옴 (프론트 파일 전송 + 첫 API)
// 먼저: node scripts/load-test/collect-assets.mjs <BASE> <MAP>   → assets.json
// 단계마다 따로 실행하는 걸 권장한다 (run-f1.sh). 중단 평가(delayAbortEval)가 실행 시작 기준이라 한 실행에 여러 단계를 넣으면 뒤 단계는 유예 없이 평가된다.
// 실행: k6 run -e BASE=https://dev.hanmadi.link -e MAP=<mapId> [-e HOST_IP=<dev 사설 IP> -e ALLOWED_HOST_IP=<같은 값>] [-e MUSIC=0] [-e RATES=5,10,15] [-e STEP_S=180] f1-first-visit.js
// 가상 사용자 1명 = HTML → (JS·CSS·글꼴) 동시 6개 → /api/me, /api/milemaps/{id} → (MUSIC≠0이면) 음악
//
// visit_ms 는 "화면 파일을 다 받는 시간"이다. API · 렌더링을 포함하지 않으니 화면 준비 시간으로 읽지 않는다.
// 한계: 브라우저의 HTTP/2 다중화 · 자원 발견 순서 · 음악 Range 요청은 재현하지 않는다. 절대 수치가 아니라 병목의 종류를 보는 용도다.
import http from "k6/http";
import { check } from "k6";
import { Trend } from "k6/metrics";

const BASE = (__ENV.BASE || "").replace(/\/+$/, "");
const MAP = __ENV.MAP;
if (!BASE || !MAP) throw new Error("-e BASE=... -e MAP=... 이 필요해요");
// 운영 도메인은 환경변수로 허용 목록에 넣어도 거부하고, 이름 대신 IP 를 지정(HOST_IP)할 때는 사설 대역만 받는다(운영 공인 IP 차단)
if (/milero\.kr/i.test(BASE + "," + (__ENV.ALLOWED_BASE || ""))) throw new Error("운영 도메인에는 부하를 보내지 않아요");
if (__ENV.HOST_IP && !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(__ENV.HOST_IP)) throw new Error("HOST_IP 는 사설 IP 만 허용해요: " + __ENV.HOST_IP);

// 운영 보호: 허용 목록에 있는 곳에만 쏜다 (운영 · 임의 주소 · 사설 IP 오타 모두 막는다)
const ALLOWED_BASE = ["https://dev.hanmadi.link", "http://localhost:3000", "http://localhost:8080", ...(__ENV.ALLOWED_BASE || "").split(",").filter(Boolean)]; // 임시 시험 서버 이름은 실행할 때 따로 넘겨요(운영 도메인은 위에서 거부해요)
const ALLOWED_HOST_IP = (__ENV.ALLOWED_HOST_IP || "").split(",").filter(Boolean); // dev 사설 IP 는 레포에 적지 않고 실행할 때 따로 넘겨요(운영 IP 를 실수로 넣는 것을 막는 두 번째 확인)
if (!ALLOWED_BASE.includes(BASE)) throw new Error(`허용되지 않은 BASE: ${BASE} (허용: ${ALLOWED_BASE.join(", ")})`);
if (__ENV.HOST_IP && !ALLOWED_HOST_IP.includes(__ENV.HOST_IP)) throw new Error(`허용되지 않은 HOST_IP: ${__ENV.HOST_IP}`);

const MUSIC = __ENV.MUSIC !== "0";
const RATES = (__ENV.RATES || "5,10,15").split(",").map(Number);
const stepS = Number(__ENV.STEP_S || 180); // 단계마다 유지하는 초
const GAP = Number(__ENV.GAP || 30); // 단계 사이 쉬는 초 (gracefulStop 보다 길게)
const GRACEFUL_S = 15;

const A = JSON.parse(open("./assets.json")).assets;
const files = A.filter((x) => ["js", "css", "font", "other"].includes(x.kind)).map((x) => x.path);
const music = A.filter((x) => x.kind === "music").map((x) => x.path);

// 같은 VPC에서 쏠 때 공인 주소 대신 사설 IP로 (TLS 이름은 그대로, 데이터 전송 요금 없음)
const host = BASE.replace(/^https?:\/\//, "").split("/")[0];
const hosts = __ENV.HOST_IP ? { [host]: __ENV.HOST_IP } : {};

const sc = {};
const th = {
  dropped_iterations: ["count==0"], // 목표 도착률을 못 맞췄으면(발생기 · 서버 포화) 실패로 표시
};
RATES.forEach((r, i) => {
  const n = "r" + r;
  sc[n] = {
    executor: "constant-arrival-rate", rate: r, timeUnit: "1s", duration: stepS + "s",
    startTime: i * (stepS + GAP) + "s", gracefulStop: GRACEFUL_S + "s",
    preAllocatedVUs: Math.max(20, r * 4), maxVUs: Math.max(100, r * 40), tags: { stage: n },
  };
  // 단계별로 평가해서 "최근 상태"에 가깝게 중단한다 (전체 누적이면 앞 단계가 희석한다)
  th[`http_req_failed{stage:${n}}`] = [{ threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "20s" }, "rate<0.01"];
  th[`visit_ms{stage:${n}}`] = ["p(95)<3000"];
  th[`http_req_duration{stage:${n},name:api_map}`] = ["p(95)<1000"];
  th[`checks{stage:${n}}`] = ["rate>0.99"]; // 200 이어도 내용이 틀리면(HTML 아님, 다른 지도) 실패
  th[`http_req_duration{stage:${n},name:api_me}`] = ["p(95)<500"];
});
export const options = {
  scenarios: sc, thresholds: th, hosts, batchPerHost: 6, maxRedirects: 0, // 리다이렉트를 따라가지 않는다
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

const visit = new Trend("visit_ms", true);
// ENC=identity 로 압축 없는 응답을 받아 서버 CPU 가 압축 때문인지 가른다 (원인 확인용, 평소엔 브라우저와 같은 값)
const ENC = __ENV.ENC || "gzip, deflate, br";
const H = { "Accept-Encoding": ENC, "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) k6-f1" };
const req = (name, extra) => ({ headers: H, timeout: "30s", tags: { name }, ...extra });

export default function firstVisit() {
  const t0 = Date.now();
  const html = http.get(`${BASE}/c/${MAP}`, req("html"));
  check(html, { "html 200": (r) => r.status === 200, "html 에 _next": (r) => typeof r.body === "string" && r.body.includes("/_next/") });
  http.batch(files.map((p) => ["GET", `${BASE}${p}`, null, req("static")]));
  visit.add(Date.now() - t0);
  // 비로그인은 401 이 정상. 이 요청에만 적용한다 (HTML · 지도 API 의 4xx/5xx 는 실패로 센다)
  http.get(`${BASE}/api/me`, req("api_me", { responseCallback: http.expectedStatuses(200, 401) }));
  const map = http.get(`${BASE}/api/milemaps/${MAP}`, req("api_map"));
  check(map, { "map 200": (r) => r.status === 200, "map 내용": (r) => typeof r.body === "string" && r.body.includes(MAP) });
  if (MUSIC) for (const p of music) http.get(`${BASE}${p}`, req("music"));
}
