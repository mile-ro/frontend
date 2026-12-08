const FLAG = "milero:chunk-reloaded";
const CHUNK_ERROR = /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed/i;

/**
 * 배포가 바뀌면 열어 둔 탭이 사라진 옛 청크를 찾다가 실패해요. 이 에러면 새로 불러와요.
 * 방금(10초 안) 새로 불러왔는데 또 실패하면 무한 반복을 막으려고 멈춰요. 오래 열어 둔 탭의 다음 배포는 다시 받아요.
 * true 면 새로 불러오는 중이에요.
 */
const LOOP_GUARD_MS = 10_000;

export const isChunkError = (error: unknown) =>
  CHUNK_ERROR.test(error instanceof Error ? `${error.name} ${error.message}` : String(error));

/** 「다시 시도」: 청크 에러는 retry 로는 같은 실패가 반복돼서(저장소가 막힌 인앱 포함) 새로 불러와요 */
export const retryOrReload = (error: unknown, retry: () => void) => (isChunkError(error) ? location.reload() : retry());

export function reloadOnceIfChunkError(error: unknown): boolean {
  if (!isChunkError(error)) return false;
  try {
    const at = Number(sessionStorage.getItem(FLAG));
    if (at && Date.now() - at < LOOP_GUARD_MS) return false;
    sessionStorage.setItem(FLAG, String(Date.now()));
  } catch {
    return false; // 저장소가 막힌 인앱: 반복될 수 있어서 새로 불러오지 않아요
  }
  location.reload();
  return true;
}
