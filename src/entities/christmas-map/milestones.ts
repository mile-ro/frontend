import districts from "@/entities/sigungu/sigungu.json";

/**
 * 마일스톤 장식 (#124). 조건을 채우면 섬에 저절로 생겨요(놓는 자리를 고르지 않아요).
 * 조건은 편지 수 · 누적 거리(받은 편지마다 내 동네까지 직선 거리를 더한 값) 둘뿐이라 서버 없이 핀으로 계산해요.
 * 내 동네 트리는 섬을 만들 때부터 별만 달고 서 있어요(island.ts). 첫 마일스톤은 그 트리에 장식이 붙는 단계예요.
 * 쉬운 것부터: 트리 장식(1통) → 해안 꼬마전구(100km) → 산타 오두막(5통) → 하늘 편지 기차(300km) → 오로라(20통)
 */
export type DecorId = "tree" | "bulbs" | "cabin" | "train" | "aurora";
export type Milestone = { id: DecorId; name: string; short: string; need: { letters: number } | { km: number }; where: string; about: string };

export const MILESTONES: Milestone[] = [
  { id: "tree", name: "트리 장식", short: "트리 장식", need: { letters: 1 }, where: "내 동네 트리", about: "별만 단 내 동네 트리에 반짝이는 꼬마전구와 장식볼이 달려요." },
  { id: "bulbs", name: "해안 꼬마전구", short: "꼬마전구", need: { km: 100 }, where: "섬 해안", about: "섬 둘레를 따라 알록달록 꼬마전구 줄이 켜져요." },
  { id: "cabin", name: "산타 오두막", short: "오두막", need: { letters: 5 }, where: "요정이 없는 눈밭", about: "굴뚝에서 연기가 피어오르는 따뜻한 통나무집이 생겨요." },
  { id: "train", name: "하늘 편지 기차", short: "기차", need: { km: 300 }, where: "섬 뒤 하늘", about: "편지 봉투를 실은 기차가 하늘 궤도를 칙칙폭폭 돌아요." },
  { id: "aurora", name: "오로라", short: "오로라", need: { letters: 20 }, where: "밤하늘", about: "섬 뒤 밤하늘에 초록 · 보라 빛이 출렁여요." },
];

const byCode = new Map(districts.map((d) => [d.code, d]));
/** 두 시군구 중심 사이 직선 거리(km) */
export function kmBetween(a: string, b: string) {
  const p = byCode.get(a), q = byCode.get(b);
  if (!p || !q) return 0;
  const lat = ((p.latitude + q.latitude) / 2) * (Math.PI / 180);
  return Math.hypot((q.longitude - p.longitude) * 111.32 * Math.cos(lat), (q.latitude - p.latitude) * 110.57);
}

export type Progress = { letters: number; km: number };
/** 받은 편지 수와 누적 거리. codes: 편지마다 출발 시군구 */
export function progressOf(ownerCode: string, codes: string[]): Progress {
  return { letters: codes.length, km: Math.round(codes.reduce((sum, code) => sum + kmBetween(ownerCode, code), 0)) };
}

export const isOpen = (m: Milestone, p: Progress) => ("letters" in m.need ? p.letters >= m.need.letters : p.km >= m.need.km);
/** 「편지 5통」 · 「누적 300km」 */
export const needText = (m: Milestone) => ("letters" in m.need ? `편지 ${m.need.letters}통` : `누적 ${m.need.km}km`);
/** 카드 아래 짧은 조건: 「5통」 · 「300km」 */
export const needShort = (m: Milestone) => ("letters" in m.need ? `${m.need.letters}통` : `${m.need.km}km`);
/** 지금까지: 「3/5통」 · 「120/300km」 */
export const progressText = (m: Milestone, p: Progress) =>
  "letters" in m.need ? `${Math.min(p.letters, m.need.letters)}/${m.need.letters}통` : `${Math.min(p.km, m.need.km)}/${m.need.km}km`;
export const openCount = (p: Progress) => MILESTONES.filter((m) => isOpen(m, p)).length;
/** 지도에서 바로: 열린 장식 수(헤더 마일스톤 배지) */
export const openCountOf = (map: { ownerSigunguCode: string; pins: { departureSigunguCode: string | null }[] }) =>
  openCount(progressOf(map.ownerSigunguCode, map.pins.map((p) => p.departureSigunguCode ?? map.ownerSigunguCode)));
