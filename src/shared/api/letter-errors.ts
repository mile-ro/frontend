import { isApiError } from "./http";

/**
 * 편지 편집 API(PATCH · upload-url · 사진 삭제 · 봉인 · 닉네임)가 돌려주는 에러를 행동 하나로 묶어요.
 * 서버 판정 순서는 404 → 403 NOT_LETTER_OWNER → 409 ALREADY_SEALED → 409 MAILBOX_CLOSED → 400 이라
 * 같은 요청에 어느 코드가 올지는 상황마다 달라요. 그래서 코드 하나씩만 보고 갈래를 정해요.
 *   closed: 12/25 0시가 지났어요 → "받는 시간이 끝났어요" 안내 후 C01
 *   sealed: 이미 봉인된 편지예요 → C04
 *   wrote:  이 마일섬에 이미 보낸 편지가 있어요(한 사람 한 통, ALREADY_WROTE) → 이미 보냈다는 안내
 *   lost:   쿠키를 잃었어요(NO_SESSION · 새 세션이라 옛 초안은 NOT_LETTER_OWNER) → 새 세션 · 새 초안으로 복구
 */
export type LetterErrorKind = "closed" | "sealed" | "wrote" | "lost" | "other";

export function letterErrorKind(e: unknown): LetterErrorKind {
  if (isApiError(e, "MAILBOX_CLOSED")) return "closed";
  if (isApiError(e, "ALREADY_SEALED")) return "sealed";
  if (isApiError(e, "ALREADY_WROTE")) return "wrote";
  if (isApiError(e, "NO_SESSION") || isApiError(e, "NOT_LETTER_OWNER")) return "lost";
  return "other";
}
