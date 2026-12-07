import type { z } from "zod";
import { publicEnv } from "@/shared/config/public-env";
import { syncServerClock } from "@/shared/lib/server-clock";

/**
 * 백엔드 호출은 전부 같은 출처 /api/* 로 해요.
 *   운영: Caddy 가 /api/* 를 backend 로 보내요 · 로컬: next.config.ts rewrites 가 localhost:8080 으로 보내요
 * 같은 출처라 CORS 가 없고, 세션 쿠키가 1st-party 라 인앱 브라우저에서도 붙어요.
 *
 *   await api.get(endpoints.milemap(id), mileMapSchema, { signal })   // useQuery 의 signal 을 넘기면 화면을 떠날 때 취소돼요
 *   await api.patch(endpoints.letter(letterId), { content })          // 204 처럼 본문 없는 응답은 undefined
 *
 * 실패는 모두 ApiError 로 던져요. 화면은 error.code 로만 나눠요.
 *   - 서버 에러: 계약서의 code (예: MAILBOX_CLOSED)
 *   - NETWORK_ERROR (status 0): 연결 실패
 *   - TIMEOUT (status 0): 응답이 15초(사진 올리기는 2분) 안에 안 와서 끊음. 호출자가 signal 로 취소한 건 이게 아니라 AbortError 그대로예요
 *   - INVALID_RESPONSE: 응답이 zod 스키마와 다름(계약서와 어긋남). 콘솔에 어디가 다른지 찍어요
 *
 * NEXT_PUBLIC_API_MOCK=1 이면 fetch 대신 shared/api/mock 이 응답해요 (shared/api/mock/README.md).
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

/** 특정 에러 코드인지. 예: isApiError(e, "NO_SESSION") */
export function isApiError(e: unknown, code?: string): e is ApiError {
  return e instanceof ApiError && (code === undefined || e.code === code);
}

type Init = { signal?: AbortSignal; keepalive?: boolean }; // keepalive: 화면을 닫는 중에도 요청을 끝까지 보내요 (자동 저장)

const REQUEST_TIMEOUT_MS = 15_000;
// 사진은 5MB 까지라 느린 망에서 15초로는 모자라요. 주소 서명은 요청을 "시작"할 때만 보니까 올리는 중에 60초가 지나도 괜찮아요
const UPLOAD_TIMEOUT_MS = 120_000;

const networkError = () => new ApiError(0, "NETWORK_ERROR", "인터넷 연결을 확인해 주세요");
const timeoutError = () => new ApiError(0, "TIMEOUT", "응답이 너무 늦어요. 잠시 후 다시 시도해 주세요");
const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/** 서버가 본문을 안 줬을 때(HTTP/2 는 statusText 도 비어요) 보여 줄 문구 */
function defaultMessage(status: number) {
  if (status === 401) return "다시 시작해 주세요";
  if (status === 403) return "이 작업을 할 수 없어요";
  if (status === 404) return "찾을 수 없어요";
  if (status === 409) return "지금은 할 수 없어요";
  if (status === 429) return "잠시 후 다시 시도해 주세요";
  if (status >= 500) return "서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요";
  return "요청을 처리하지 못했어요";
}

/**
 * 호출자의 signal 과 시간 제한을 하나로 합쳐요. AbortSignal.any/timeout 은 구형 인앱 WebView(Safari 17.4 · Chrome 116 미만)에
 * 없어서 AbortController + setTimeout 으로 직접 합쳐요(어디서나 같은 코드). 끝나면 꼭 done() 으로 타이머를 치워요.
 * fail(e): 시간 초과 → TIMEOUT, 호출자 취소 → AbortError 그대로, 그 밖 → NETWORK_ERROR
 */
export function deadline(ms: number, outer?: AbortSignal) {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, ms);
  const onOuter = () => ctrl.abort();
  if (outer?.aborted) ctrl.abort();
  else outer?.addEventListener("abort", onOuter, { once: true });
  return {
    signal: ctrl.signal,
    done: () => { clearTimeout(timer); outer?.removeEventListener("abort", onOuter); },
    fail: (e: unknown) => {
      if (outer?.aborted) return isAbort(e) ? e : new DOMException("Aborted", "AbortError");
      return timedOut ? timeoutError() : isAbort(e) ? e : networkError();
    },
  };
}

async function request<T>(path: string, method: string, schema?: z.ZodType<T>, body?: unknown, init?: Init): Promise<T> {
  const d = deadline(REQUEST_TIMEOUT_MS, init?.signal);
  try {
    let res: Response;
    try {
      res = publicEnv.apiMock
        ? await (await import("./mock")).mockFetch(method, path, body)
        : await fetch(path, {
            method,
            credentials: "same-origin",
            headers: body === undefined ? undefined : { "content-type": "application/json" },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: d.signal,
            keepalive: init?.keepalive,
          });
    } catch (e) {
      throw d.fail(e); // TanStack Query 취소는 AbortError 그대로 넘겨요
    }

    const date = res.headers.get("date");
    if (date) syncServerClock(date);

    if (!res.ok) {
      // 본문이 JSON null · 문자열 · 배열이거나 비어 있어도 항상 ApiError 로 던져요
      const raw: unknown = await res.json().catch(() => null);
      const err = (typeof raw === "object" && raw !== null ? raw : {}) as { code?: unknown; message?: unknown };
      const code = typeof err.code === "string" && err.code ? err.code : "UNKNOWN";
      const message = typeof err.message === "string" && err.message.trim() ? err.message : defaultMessage(res.status);
      throw new ApiError(res.status, code, message);
    }
    let text: string;
    try {
      text = await res.text();
    } catch (e) {
      throw d.fail(e); // 본문을 받다가 시간이 넘어도 TIMEOUT
    }
    if (!text) return undefined as T;

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new ApiError(res.status, "INVALID_RESPONSE", "응답을 읽지 못했어요");
    }
    if (!schema) return json as T;
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      console.error(`[api] ${method} ${path} 응답이 스키마와 달라요`, parsed.error.issues);
      throw new ApiError(res.status, "INVALID_RESPONSE", "응답을 읽지 못했어요");
    }
    return parsed.data;
  } finally {
    d.done();
  }
}

export const api = {
  get: <T>(path: string, schema?: z.ZodType<T>, init?: Init) => request(path, "GET", schema, undefined, init),
  post: <T>(path: string, body?: unknown, schema?: z.ZodType<T>, init?: Init) => request(path, "POST", schema, body, init),
  patch: <T>(path: string, body?: unknown, schema?: z.ZodType<T>, init?: Init) => request(path, "PATCH", schema, body, init),
  put: <T>(path: string, body?: unknown, schema?: z.ZodType<T>, init?: Init) => request(path, "PUT", schema, body, init),
  delete: <T>(path: string, schema?: z.ZodType<T>, init?: Init) => request(path, "DELETE", schema, undefined, init),
};

/**
 * 사진 올리기 2단계: 「사진 올릴 주소 받기」로 받은 uploadUrl 에 파일을 직접 PUT 해요(우리 서버를 거치지 않아요).
 * Content-Type 과 크기가 주소를 받을 때 보낸 값과 같아야 S3 가 받아 줘요. 주소는 60초만 유효해요.
 */
export async function uploadToPresignedUrl(uploadUrl: string, file: Blob, init?: Init): Promise<void> {
  if (publicEnv.apiMock) {
    const { mockUpload } = await import("./mock");
    if (!(await mockUpload(uploadUrl, file))) throw new ApiError(403, "UPLOAD_FAILED", "사진을 올리지 못했어요");
    return;
  }
  const d = deadline(UPLOAD_TIMEOUT_MS, init?.signal);
  try {
    const res = await fetch(uploadUrl, { method: "PUT", headers: { "content-type": file.type }, body: file, signal: d.signal });
    if (!res.ok) throw new ApiError(res.status, "UPLOAD_FAILED", "사진을 올리지 못했어요");
  } catch (e) {
    throw e instanceof ApiError ? e : d.fail(e);
  } finally {
    d.done();
  }
}
