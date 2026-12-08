import { isServer, QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/http";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // 기본(online)은 오프라인이면 요청을 멈춰 두고(paused) 에러 화면도 안 떠요. 인앱에서 navigator.onLine 이 틀려도 막히지 않게,
        // 항상 요청해서 실패하면 한 번 더 해 보고 에러 화면을 보여요
        networkMode: "always",
        // 4xx · 응답 모양 다름은 다시 불러도 같아요. 네트워크(status 0) · 5xx 만 한 번 더
        retry: (count, error) =>
          !(error instanceof ApiError && error.status >= 200 && error.status < 500) && count < 1,
        // 인앱 브라우저는 앱을 오가며 포커스가 자주 바뀌어서 포커스 때 다시 부르지 않아요
        refetchOnWindowFocus: false,
      },
      // 쓰기는 재시도하지 않아요 (봉인을 두 번 보내지 않게)
      // networkMode: 오프라인에서 쓰기가 멈춰 있다가 나중에 몰래 보내지지 않고(버튼도 안 얼어요), 바로 실패해요
      mutations: { retry: false, networkMode: "always" },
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
