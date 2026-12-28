/**
 * 프리소마 1기 성과공유회 행사장(#218)의 장소와 자리.
 * 좌표는 three.js 장면 좌표(y 위, +z 가 입구 쪽)이고 공간 배율 1.2 를 이미 곱한 값이에요. 가구 · 캐릭터 크기는 곱하지 않아요.
 * 닉네임만 담아요. 실명은 넣지 않아요.
 */
export type PlaceId = "b1" | "b2" | "b3" | "b4" | "b5" | "b6" | "mt" | "st" | "rv";
/** 장소 + 자리 번호 1자(0부터). 예: "b30"(커비), "mt0"(테리) — 명부(#220)와 같은 형식 */
export type SeatCode = `${PlaceId}${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
export type PresomaActor = { seat: SeatCode; letterCount: number; mine: boolean };

export type Seat = { code: SeatCode; nickname: string; role: string; slot: [x: number, z: number] /* 처음 서는 자리 */ };
export type Place = {
  id: PlaceId;
  num?: number; // 부스 번호(부스만)
  name: string; // 부스는 서비스 이름
  team: string;
  time?: string; // 발표 시각(부스만)
  color: string; // 부스 색 = 연수생 요정 옷 색. 여섯 팀이 한눈에 갈리게 노랑 · 하늘 · 초록 · 보라 · 주황 · 분홍
  x: number;
  z: number;
  floor: number; // 캐릭터 발 높이
  area: [x0: number, x1: number, z0: number, z1: number]; // 캐릭터가 걸어 다니는 범위
  label: [x: number, y: number, z: number]; // 장소 라벨 자리
  view: { y: number; z: number; r: number }; // 장소를 눌렀을 때 카메라가 보는 높이 · 앞뒤(x 는 장소 x) · 화면에 담을 반지름
  seats: Seat[];
};

const K = 1.2;
const seats = (id: PlaceId, people: [nickname: string, role: string][], slot: (i: number) => [number, number]): Seat[] =>
  people.map(([nickname, role], i) => ({ code: `${id}${i}` as SeatCode, nickname, role, slot: slot(i) }));

function booth(num: 1 | 2 | 3 | 4 | 5 | 6, name: string, team: string, time: string, color: string, px: number, pz: number, names: string[]): Place {
  const id = `b${num}` as const, x = px * K, z = pz * K;
  return {
    id, num, name, team, time, color, x, z, floor: 0.08,
    area: [x - 1.9, x + 1.9, z + 1.55, z + 2.75],
    label: [x, 3.45, z],
    view: { y: 1.1, z: z + 0.8, r: 3.2 },
    seats: seats(id, names.map((n, i) => [n, i ? "팀원" : "팀장"]), (i) => [x + (i - (names.length - 1) / 2) * 1.2, z + 1.75 + (i % 2 ? 0.55 : 0)]),
  };
}

const mentor = { x: -11.6 * K, z: -1.2 * K };
const staff = { x: 8.85 * K, z: 4.7 * K };

export const PLACES: Place[] = [
  booth(1, "집사", "미아팀", "15:10", "#f2c230", 0.5, -3.95, ["미아", "등대", "감야", "미니"]),
  booth(2, "okicue", "지니팀", "15:20", "#3fa7ec", 4.55, -3.95, ["지니", "상현", "마루", "원이"]),
  booth(3, "마일로", "커비팀", "15:30", "#3c9e57", 8.6, -3.95, ["커비", "소니", "카일", "우찬"]),
  booth(4, "Beautiful Voice", "카본팀", "15:40", "#8b5fd6", 8.6, 1.6, ["카본", "옵마", "주드", "해나"]),
  booth(5, "PNU AI", "David팀", "15:50", "#f08a2c", 4.55, 1.6, ["David", "에디", "신지"]),
  booth(6, "헬프리", "카티팀", "16:00", "#ee86bd", 0.5, 1.6, ["카티", "감자", "리릭", "훈"]),
  {
    id: "mt", name: "멘토님", team: "멘토님", color: "#d6453d", ...mentor, floor: 0.51, // 단상 위
    area: [mentor.x - 2.2, mentor.x + 2.4, mentor.z - 3.3, mentor.z + 3],
    label: [mentor.x, 3.1, mentor.z],
    view: { y: 1, z: mentor.z, r: 4.6 },
    seats: seats(
      "mt",
      [["테리", "기술 멘토"], ["로보", "기술 멘토"], ["도리", "기술 멘토"], ["아크", "기획 멘토"], ["스카이", "기획 멘토"], ["제이슨", "코테의 신"]], // 새 사람은 끝에 붙여요(자리 코드가 명부에 저장돼요)
      (i) => [mentor.x + (i % 2 ? -0.5 : 0.9), mentor.z - 2.6 + i * 1.05], // 6명이 단상(area) 안에 들어오게
    ),
  },
  {
    id: "st", name: "운영진", team: "운영진", color: "#8a5a34", ...staff, floor: 0.08,
    area: [staff.x - 1.35, staff.x + 1.35, 5.05, 5.75], // 접수대 뒤
    label: [staff.x + 0.2, 2.5, 5.6],
    view: { y: 0.8, z: 5.6, r: 2.7 },
    seats: seats("st", [["뚜뚜", "운영진"], ["쳇쳇", "운영진"], ["라헬", "운영진"]], (i) => [staff.x + (i - 1) * 1.3, 5.45]),
  },
  // 후기 부스(센터 업무 공간). 참가자가 아니라서 캐릭터 고르기에는 없고, 섬은 publicEnv.presomaReviewId 예요
  {
    id: "rv", name: "후기 부스", team: "후기 부스", color: "#1fa89a", x: 13.6 * K, z: -1.2 * K, floor: 0.08,
    area: [13.6 * K - 1.9, 13.6 * K + 1.9, -1.2 * K + 1.55, -1.2 * K + 2.75],
    label: [13.6 * K, 3.45, -1.2 * K],
    view: { y: 1.1, z: -1.2 * K + 0.8, r: 3.2 },
    seats: seats("rv", [["센터", "후기"]], () => [13.6 * K, -1.2 * K + 1.75]),
  },
];

export const placeOf = (seat: SeatCode) => PLACES.find((p) => seat.startsWith(p.id))!;
export const seatOf = (seat: SeatCode) => placeOf(seat).seats.find((s) => s.code === seat);

/** "커비팀 카일" · "테리 멘토님" · "운영진 뚜뚜" */
export function fullName(seat: SeatCode) {
  const { id, team } = placeOf(seat), { nickname } = seatOf(seat)!;
  return id === "mt" ? `${nickname} ${team}` : `${team} ${nickname}`;
}

/** 3D 캐릭터 모양(milo-3d buildMilo 에 넘겨요): 멘토님 산타 · 운영진 루돌프 · 연수생은 부스 색 요정, 팀장은 왕관 */
export type SeatLook = { outfit: "santa" | "reindeer" | "elf"; elfColor: number; leader: boolean };
export function lookOf(seat: SeatCode): SeatLook {
  const place = placeOf(seat);
  return {
    outfit: place.id === "mt" ? "santa" : place.id === "st" ? "reindeer" : "elf",
    elfColor: Number.parseInt(place.color.slice(1), 16),
    leader: seatOf(seat)?.role === "팀장",
  };
}

/** 3D 캐릭터(milo-3d)를 그대로 그려 둔 그림. 팀 색 요정 · 팀장은 왕관 · 멘토님 산타 · 운영진 루돌프. 팀 색을 바꾸면 그림도 다시 그려야 해요 */
export function portraitOf(seat: SeatCode) {
  const place = placeOf(seat);
  return `/seasons/christmas/presoma/${place.id}${place.num && seatOf(seat)?.role === "팀장" ? "-lead" : ""}.webp`;
}
