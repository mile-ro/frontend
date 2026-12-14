import type { QueryClient } from "@tanstack/react-query";
import { letterDraftSchema, letterSchema, type Letter } from "@/entities/letter/model";
import { endpoints } from "@/shared/api/endpoints";
import { api, ApiError } from "@/shared/api/http";
import { queryKeys } from "@/shared/query/keys";

/** 복구는 한 화면에서 이 횟수까지만 해요. 넘으면 무한 반복 대신 실패로 알려요 */
export const MAX_RECOVERIES = 2;

/** 화면에 있는 값. 새 초안에 그대로 옮겨 담아요 (사진 · 스티커는 파일이 없어서 못 옮겨요) */
export type DraftSnapshot = { senderNickname: string | null; content: string; envelopeDesign: string | null; sigunguCode: string | null };

/**
 * 쿠키를 잃은 방문자 복구: POST /api/sessions(새 익명 사용자) → POST /api/letters(새 초안 · 새 닉네임)
 * → 화면의 본문 · 오브제 · 지역을 PATCH → 닉네임은 따로 PATCH → 초안 캐시 교체. 새 편지를 돌려줘요.
 * 닉네임은 서버가 거절할 수 있어서(빈 값 · 10자 초과 · 제어문자) 따로 보내고, 실패해도 새로 뽑힌 이름으로 이어 써요(본문은 지켜요).
 * 동시에 여러 요청이 실패해도 복구는 한 번만 하고(같은 Promise), 횟수는 MAX_RECOVERIES 까지예요.
 * 닫힘 · 주인 에러 등은 그대로 던져서 부르는 쪽이 같은 에러 매핑으로 처리해요.
 */
export function createLetterRecovery(qc: QueryClient, milemapId: string, snapshot: () => DraftSnapshot) {
  let inflight: Promise<Letter> | null = null;
  let count = 0;
  return (): Promise<Letter> => {
    if (inflight) return inflight;
    if (count >= MAX_RECOVERIES) return Promise.reject(new ApiError(0, "RECOVERY_LIMIT", "복구를 여러 번 했어요"));
    count++;
    const run = (async () => {
      await api.post<void>(endpoints.sessions);
      const { letterId } = await api.post(endpoints.letters, { milemapId }, letterDraftSchema);
      const s = snapshot();
      const body: Record<string, string> = {};
      if (s.content.trim()) body.content = s.content;
      if (s.envelopeDesign) body.envelopeDesign = s.envelopeDesign;
      if (s.sigunguCode) body.sigunguCode = s.sigunguCode;
      if (Object.keys(body).length > 0) await api.patch(endpoints.letter(letterId), body);
      const nickname = s.senderNickname?.trim();
      if (nickname) await api.patch(endpoints.letter(letterId), { senderNickname: nickname }).catch(() => {}); // 못 바꾸면 화면이 「이름이 ○○(으)로 바뀌었어요」라고 알려요
      const fresh = await api.get(endpoints.letter(letterId), letterSchema);
      qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), fresh);
      void qc.invalidateQueries({ queryKey: queryKeys.me });
      return fresh;
    })().finally(() => { inflight = null; });
    inflight = run;
    return run;
  };
}
