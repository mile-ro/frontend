"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Letter, PhotoLayout } from "@/entities/letter/model";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import { nextSaveStatus, type SaveEvent, type SaveStatus } from "../lib/save-status";

const DELAY_MS = 1500;

type Draft = { content: string; photoLayout: PhotoLayout | null }; // photoLayout: 사진이 없으면 null
const layoutKey = (l: PhotoLayout | null | undefined) => (l ? `${l.x},${l.y},${l.scale}` : "");

/**
 * 본문 · 사진 위치 자동 저장 (PATCH /api/letters/{id}, 204). 임시 저장 버튼은 없어요.
 * - 입력(또는 사진 끌기 · 확대)이 1.5초 멈추면 저장해요
 * - 화면을 떠날 때(다른 앱으로 가기 · 탭 닫기 · 뒤로 가기)도 저장해요. 닫히는 중에도 가도록 keepalive 로 보내요
 * - 바뀐 칸만 보내고, 바뀐 게 없으면 보내지 않아요. 저장하면 초안 캐시도 바꿔서, 나갔다 다시 들어와도 그대로 보여요
 * flush(): 「다 썼어요」에서 기다렸다가 다음 단계로 가요(실패하면 던져요)
 * status: 저장됨 · 저장 중 · 저장 실패 표시용. retry(): 실패했을 때 「다시 시도」
 */
export function useAutosaveLetter(milemapId: string, letter: Letter | undefined, draft: Draft, onError?: (e: unknown, letterId: number) => void) {
  const qc = useQueryClient();
  const letterId = letter?.letterId;
  const savedContent = letter ? letter.content ?? "" : undefined;
  const savedLayout = layoutKey(letter?.photo?.layout);
  const latest = useRef({ letterId, ...draft });
  const onErrorRef = useRef(onError); // 입력 중 저장이 실패하면 알려 줘요(쿠키 소실 · 닫힘 · 봉인)
  const lastSaved = useRef({ content: savedContent, layout: savedLayout });
  useEffect(() => {
    latest.current = { letterId, ...draft };
    onErrorRef.current = onError;
  });
  useEffect(() => {
    lastSaved.current = { content: savedContent, layout: savedLayout }; // 서버에 있는 값 (처음 받았을 때 · 사진을 붙이거나 뺐을 때)
  }, [letterId, savedContent, savedLayout]);

  // 상태는 어느 초안의 것인지 같이 들고 있어요. 초안이 바뀌면(쿠키 소실 복구) 저장 상태는 새로 시작하고, 옛 초안의 저장 결과는 반영하지 않아요
  const [saved, setSaved] = useState<{ id: number | undefined; status: SaveStatus }>({ id: undefined, status: "idle" });
  const status: SaveStatus = saved.id === letterId ? saved.status : "idle";
  const inflight = useRef({ id: undefined as number | undefined, n: 0 });
  const mark = useCallback((event: SaveEvent, id: number) => {
    if (id !== latest.current.letterId) return; // 이미 바뀐 초안의 저장
    if (inflight.current.id !== id) inflight.current = { id, n: 0 };
    inflight.current.n += event === "start" ? 1 : -1;
    const n = inflight.current.n;
    setSaved((prev) => ({ id, status: nextSaveStatus(prev.id === id ? prev.status : "idle", event, n) }));
  }, []);

  const save = useCallback(async (keepalive = false) => {
    const { letterId: id, content, photoLayout } = latest.current;
    if (id === undefined) return;
    const body: { content?: string; photoLayout?: PhotoLayout } = {};
    if (content !== lastSaved.current.content) body.content = content;
    if (photoLayout && layoutKey(photoLayout) !== lastSaved.current.layout) body.photoLayout = photoLayout;
    if (Object.keys(body).length === 0) {
      if (!keepalive) setSaved((prev) => (prev.id === id && prev.status === "error" ? { id, status: "saved" } : prev)); // 저장할 게 없으면 실패 표시도 걷어요(복구한 새 초안 등)
      return;
    }
    const at = id;
    if (!keepalive) mark("start", at); // 떠나는 중 저장은 화면이 없어져서 표시하지 않아요
    try {
      await api.patch(endpoints.letter(id), body, undefined, { keepalive });
    } catch (e) {
      if (!keepalive) mark("fail", at);
      throw e;
    }
    if (!keepalive) mark("ok", at);
    lastSaved.current = { content, layout: photoLayout ? layoutKey(photoLayout) : lastSaved.current.layout };
    qc.setQueryData<Letter>(queryKeys.letterDraft(milemapId), (old) => old && {
      ...old,
      content,
      photo: old.photo && photoLayout ? { ...old.photo, layout: photoLayout } : old.photo,
    });
  }, [qc, milemapId, mark]);

  const draftKey = `${draft.content}\u0000${layoutKey(draft.photoLayout)}`;
  useEffect(() => {
    const { content, photoLayout } = latest.current; // 위 effect 가 먼저 돌아서 이번 렌더 값이에요
    const changed = content !== lastSaved.current.content
      || (photoLayout !== null && layoutKey(photoLayout) !== lastSaved.current.layout);
    if (letterId === undefined || !changed) return;
    const timer = setTimeout(() => save().catch((e) => onErrorRef.current?.(e, letterId)), DELAY_MS); // 그 밖의 실패는 다음 입력이나 떠날 때 다시 보내요
    return () => clearTimeout(timer);
  }, [letterId, draftKey, save]);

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

  return { flush: () => save(), retry: () => {
    const id = latest.current.letterId;
    return save().catch((e) => id !== undefined && onErrorRef.current?.(e, id));
  }, status };
}
