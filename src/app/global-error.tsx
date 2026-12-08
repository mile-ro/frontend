"use client";

import { useEffect } from "react";
import { reloadOnceIfChunkError, retryOrReload } from "@/shared/lib/chunk-reload";

/**
 * 루트 layout 이 실패했을 때 layout 을 대신해요. 전역 CSS(globals.css · 토큰)가 안 실려서 자체 html/body 와 인라인 스타일을 써요.
 * 색은 토큰 값(--bg · --text · --text-sub · --primary)을 그대로 옮겼어요.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reloadOnceIfChunkError(error);
  }, [error]);

  return (
    <html lang="ko">
      <body style={{ margin: 0, background: "#f8f9fa", color: "#16201c", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", justifyContent: "center", gap: 12, padding: 20, boxSizing: "border-box" }}>
          <h1 style={{ margin: 0, fontSize: 26, lineHeight: "35px" }}>문제가 생겼어요</h1>
          <p style={{ margin: 0, color: "#5e6964" }}>잠시 후 다시 시도해 주세요.</p>
          <button
            type="button"
            onClick={() => retryOrReload(error, retry)}
            style={{ height: 54, border: 0, borderRadius: 999, background: "#1f4a3a", color: "#fff", fontSize: 16, fontWeight: 600 }}
          >
            다시 시도
          </button>
        </main>
      </body>
    </html>
  );
}
