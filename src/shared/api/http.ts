import type { z } from "zod";
import { syncServerClock } from "@/shared/lib/server-clock";

/**
 * 백엔드 호출은 전부 같은 출처 /api/* 로 해요.
 *   운영: Caddy 가 /api/* 를 backend 로 보내요 · 로컬: next.config.ts rewrites 가 localhost:8080 으로 보내요
 * 같은 출처라 CORS 가 없고, 세션 쿠키가 1st-party 라 인앱 브라우저에서도 붙어요.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string, // backend ErrorResponse.code (예: NO_SESSION)
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, method: string, schema?: z.ZodType<T>, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const date = res.headers.get("date");
  if (date) syncServerClock(date);

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new ApiError(res.status, err.code ?? "UNKNOWN", err.message ?? res.statusText);
  }
  const text = await res.text();
  if (!text) return undefined as T;
  const json: unknown = JSON.parse(text);
  return schema ? schema.parse(json) : (json as T);
}

export const api = {
  get: <T>(path: string, schema?: z.ZodType<T>) => request(path, "GET", schema),
  post: <T>(path: string, body?: unknown, schema?: z.ZodType<T>) => request(path, "POST", schema, body),
};
