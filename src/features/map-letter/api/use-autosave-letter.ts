"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import type { Letter } from "@/entities/letter/model";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";

const DELAY_MS = 1500;

/**
 * 본문 자동 저장 (PATCH /api/letters/{id}, 204). 임시 저장 버튼은 없어요.
 * - 입력이 1.5초 멈추면 저장해요
 * - 화면을 떠날 때(다른 앱으로 가기 · 탭 닫기 · 뒤로 가기)도 저장해요. 닫히는 중에도 가도록 keepalive 로 보내요
 * - 바뀐 게 없으면 보내지 않아요. 저장하면 초안 캐시의 본문도 바꿔서, 나갔다 다시 들어와도 쓰던 글이 보여요
 * flush(): 「다 썼어요」에서 기다렸다가 다음 단계로 가요(실패하면 던져요)
 */
export function useAutosaveLetter(milemapId: string, letter: Letter | undefined, content: string) {
  const qc = useQueryClient();
  const letterId = letter?.letterId;
  const saved = letter ? letter.content ?? "" : undefined;
  const latest = useRef({ letterId, content });
  const lastSaved = useRef(saved);
  useEffect(() => {
    latest.current = { letterId, content };
  });
  useEffect(() => {
    lastSaved.current = saved; // 초안을 처음 받았을 때 (이어 쓰기면 쓰던 본문)
  }, [letterId, saved]);

  const save = useCallback(async (keepalive = false) => {
    const { letterId: id, content: text } = latest.current;
    if (id === undefined || text === lastSaved.current) return;
    await api.patch(endpoints.letter(id), { content: text }, undefined, { keepalive });
    lastSaved.current = text;
    qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && { ...old, content: text });
  }, [qc, milemapId]);

  useEffect(() => {
    if (letterId === undefined || content === lastSaved.current) return;
    const timer = setTimeout(() => save().catch(() => {}), DELAY_MS); // 실패하면 다음 입력이나 떠날 때 다시 보내요
    return () => clearTimeout(timer);
  }, [letterId, content, save]);

  useEffect(() => {
    const leave = () => void save(true).catch(() => {});
    const onHide = () => document.visibilityState === "hidden" && leave();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", leave);
      leave(); // 앱 안에서 다른 화면으로 갈 때
    };
  }, [save]);

  return { flush: () => save() };
}
