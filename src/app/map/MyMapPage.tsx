"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ManageLinkSheet, type ManageLinkSaved } from "@/features/manage-link/ui/ManageLinkSheet";
import { queryKeys } from "@/shared/query/keys";
import { useToast } from "@/shared/ui";

/**
 * 내 마일맵(주인). 시트 · 토스트를 언제 띄울지는 여기서 정해요.
 * - ?new=1: 만들기 응답의 관리 링크 원본(메모리)이 있으면 C00 시트, 복사하면 C00-b 토스트
 *   원본이 없으면(새로고침 등) 시트 없이 /map 으로. 원본은 시트를 닫으면 메모리에서도 지워요
 * TODO(#19): C03 지도 · 카운트다운 · 스토리에 올리기
 */
export function MyMapPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const isNew = useSearchParams().get("new") === "1";
  const [manageUrl, setManageUrl] = useState(() => qc.getQueryData<string>(queryKeys.pendingManageLink) ?? null);
  const { toast, show } = useToast("night");

  useEffect(() => {
    if (isNew && !manageUrl) router.replace("/map");
  }, [isNew, manageUrl, router]);

  const closeSheet = (saved?: ManageLinkSaved) => {
    qc.removeQueries({ queryKey: queryKeys.pendingManageLink });
    setManageUrl(null);
    router.replace("/map"); // 새로고침해도 시트가 다시 안 뜨게 ?new=1 을 지워요
    if (saved === "copied") show("관리 링크 복사 완료", { done: true });
  };

  return (
    <main data-theme="map">
      C03 내 마일맵
      {isNew && manageUrl && <ManageLinkSheet manageUrl={manageUrl} onSaved={closeSheet} onClose={() => closeSheet()} />}
      {toast}
    </main>
  );
}
