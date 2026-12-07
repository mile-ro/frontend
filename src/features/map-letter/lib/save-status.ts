/**
 * 임시저장 표시 상태. idle(아직 저장한 적 없음) → saving → saved | error.
 * 저장이 겹쳐 돌 수 있어서(자동 저장 + 「다 썼어요」) 진행 중인 개수(inflight)가 0 이 돼야 saved 로 바꿔요.
 */
export type SaveStatus = "idle" | "saving" | "saved" | "error";
export type SaveEvent = "start" | "ok" | "fail";

export function nextSaveStatus(prev: SaveStatus, event: SaveEvent, inflight: number): SaveStatus {
  if (event === "start") return "saving";
  if (event === "fail") return "error";
  if (inflight > 0) return "saving"; // 다른 저장이 아직 가는 중
  return prev === "error" ? "error" : "saved"; // 실패 뒤 성공은 start 를 거치므로 여기서는 error 를 덮지 않아요
}
