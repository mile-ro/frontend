import { useQuery } from "@tanstack/react-query";
import { openedLetterSchema } from "@/entities/letter/model";
import { api, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

const openLetter = (letterId: number) => api.post(endpoints.letterOpen(letterId), undefined, openedLetterSchema);

/**
 * C06 받은 편지 한 통 열기. POST 지만 다시 열어도 같은 값이라(처음 연 시각만 서버가 남겨요) 쿼리로 들고 있어요.
 * 본문 · 사진 주소는 이 응답에만 와요. 사진 주소는 5분만 유효해서, 만료 전(4분)에 다시 받고 오래 들고 있지 않아요(10분)
 * 화면을 켜 둔 채 만료돼서 사진이 깨지면 LetterPaper 가 다시 열어요
 * 다음 편지를 미리 열지 않아요: 여는 순간 서버가 「읽음」으로 쳐서, 안 본 편지까지 다 읽은 걸로(OPENED) 돼요
 */
export const openLetterQuery = (letterId: number) => ({
  queryKey: queryKeys.openedLetter(letterId),
  queryFn: () => openLetter(letterId),
  staleTime: 4 * 60_000,
  gcTime: 10 * 60_000,
  retry: false, // 실패하면 편지지 자리에 「다시 열기」를 보여요
});

export function useOpenLetter(letterId: number | null) {
  return useQuery({ ...openLetterQuery(letterId ?? -1), enabled: letterId !== null });
}

/** 이미 연 편지의 얼굴 주소. 서버에 새로 묻지 않아요(묻는 순간 「읽음」이 돼요). 안 열었거나 기본 얼굴이면 null */
export function useOpenedFace(letterId: number | null | undefined) {
  return useQuery({ ...openLetterQuery(letterId ?? -1), enabled: false }).data?.characterFaceUrl ?? null;
}

/**
 * 열기 실패 나누기 (API 명세 open 오류)
 * - session: 401 NO_SESSION. 쿠키가 사라졌어요 → 관리 링크로 되찾기(C09)
 * - closed: 403 NOT_RECIPIENT · 409 NOT_YET_ARRIVED · 404. 다시 눌러도 안 열려요
 * - retry: 서버 오류 · 네트워크. 「다시 열기」
 */
export type OpenFailure = "session" | "closed" | "retry";
export function openFailure(e: unknown): OpenFailure {
  if (isApiError(e, "NO_SESSION")) return "session";
  if (isApiError(e) && (e.status === 403 || e.status === 404 || e.status === 409)) return "closed";
  return "retry";
}
