import data from "../sigungu.json";

/** 시군구 (backend sigungu.csv 복사본). 서버와는 code(5자리)로만 주고받아요 */
export type Sigungu = { code: string; name: string; latitude: number; longitude: number };

export const SIGUNGU: readonly Sigungu[] = data;
const BY_CODE = new Map(SIGUNGU.map((s) => [s.code, s]));

/** 앞 2자리 = 시·도. [짧은 이름, 정식 이름] */
const SIDO: Record<string, [string, string]> = {
  "11": ["서울", "서울특별시"], "26": ["부산", "부산광역시"], "27": ["대구", "대구광역시"], "28": ["인천", "인천광역시"],
  "30": ["대전", "대전광역시"], "31": ["울산", "울산광역시"], "36": ["세종", "세종특별자치시"], "41": ["경기", "경기도"],
  "43": ["충북", "충청북도"], "44": ["충남", "충청남도"], "47": ["경북", "경상북도"], "48": ["경남", "경상남도"],
  "50": ["제주", "제주특별자치도"], "51": ["강원", "강원특별자치도"], "52": ["전북", "전북특별자치도"],
};
// 12 는 광주와 전남이 한 코드예요. 광주 5개 구(122xx~123xx)만 광주로 보여요
const GWANGJU: [string, string] = ["광주", "광주광역시"];
const JEONNAM: [string, string] = ["전남", "전라남도"];

function sidoOf(code: string): [string, string] {
  if (code.startsWith("12")) return code >= "12200" && code < "12400" ? GWANGJU : JEONNAM;
  return SIDO[code.slice(0, 2)] ?? ["", ""];
}

export const findSigungu = (code: string) => BY_CODE.get(code);

/** "수원시영통구" → "수원시 영통구" */
const spaced = (name: string) => name.replace(/^(.+?[시군])(.+[구])$/, "$1 $2");

/** 화면 이름: "서울 마포구", "경기 수원시 영통구", "세종시". 구 이름만("중구")은 여러 곳에 있어서 시·도를 꼭 붙여요 */
export function regionLabel(code: string) {
  const s = BY_CODE.get(code);
  if (!s) return "";
  const [short] = sidoOf(code);
  return s.name.startsWith(short) ? s.name : `${short} ${spaced(s.name)}`;
}

/** 목록 둘째 줄: "서울특별시" */
export const sidoLabel = (code: string) => sidoOf(code)[1];

/** 시 · 도 짧은 이름: "제주", "부산" (C05 「가장 먼 편지는 제주에서」) */
export const sidoShortLabel = (code: string) => sidoOf(code)[0];

/** 마지막 이름만: "마포구", "영통구" (방문자 「○○에서 보내기」) */
export const shortLabel = (code: string) => spaced(BY_CODE.get(code)?.name ?? "").split(" ").pop() ?? "";

const haystack = new Map(SIGUNGU.map((s) => {
  const [short, full] = sidoOf(s.code);
  return [s.code, `${short}${full}${s.name}`];
}));

/** 띄어 쓴 낱말이 모두 들어 있는 지역. "마포", "서울 마포", "수원 영통", "부산 중구" */
export function searchSigungu(query: string, limit = 20): Sigungu[] {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return SIGUNGU.filter((s) => words.every((w) => haystack.get(s.code)!.includes(w))).slice(0, limit);
}

const NEAREST_MAX_KM = 100; // 해외 접속이면 엉뚱한 시군구가 골라지지 않게 이보다 멀면 실패예요

/** 기기 안에서 가장 가까운 시군구. 좌표는 서버로 보내지 않아요. NEAREST_MAX_KM 밖이면 던져요(위치 실패와 같은 처리) */
export function nearestSigungu(latitude: number, longitude: number): Sigungu {
  const rad = Math.PI / 180;
  const cos = Math.cos(latitude * rad);
  let best = SIGUNGU[0];
  let bestD = Infinity;
  for (const s of SIGUNGU) {
    const dy = s.latitude - latitude;
    const dx = (s.longitude - longitude) * cos; // 좁은 범위라 평면 근사로 충분해요
    const d = dx * dx + dy * dy;
    if (d < bestD) [best, bestD] = [s, d];
  }
  if (Math.sqrt(bestD) * 111.32 > NEAREST_MAX_KM) throw new Error("OUT_OF_RANGE"); // 위도 1° ≈ 111km
  return best;
}
