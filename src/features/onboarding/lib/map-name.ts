/** 마일맵 이름 = 닉네임. 서버 규칙: 앞뒤 공백 뺀 1~20자 (POST /api/milemaps 400) */
export const MAP_NAME_MAX = 20;

export type MapNameProblem = "empty" | "tooLong";

export function checkMapName(raw: string): MapNameProblem | null {
  const name = raw.trim();
  if (!name) return "empty";
  if (name.length > MAP_NAME_MAX) return "tooLong"; // 한글 입력 중 maxLength 를 넘는 기기가 있어서 한 번 더
  return null;
}

export const mapNameMessage: Record<MapNameProblem, string> = {
  empty: "마일맵 이름을 써 주세요",
  tooLong: `이름은 ${MAP_NAME_MAX}자까지 쓸 수 있어요`,
};
