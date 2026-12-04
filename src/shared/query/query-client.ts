import { isServer, QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/http";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // 4xx 는 다시 불러도 같아요. 네트워크 · 5xx 만 한 번 더
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
      },
    },
  });
}

let browserClient: QueryClient | undefined;

/** 서버는 요청마다 새로, 브라우저는 하나만 */
export function getQueryClient() {
  if (isServer) return makeQueryClient();
  browserClient ??= makeQueryClient();
  return browserClient;
}
