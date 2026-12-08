/** run 이 실패하고 shouldRetry 가 참이면 딱 한 번 더 해요. presigned 주소(60초)가 만료됐을 때 새 주소로 다시 올리는 데 써요 */
export async function retryOnce<T>(run: () => Promise<T>, shouldRetry: (e: unknown) => boolean): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!shouldRetry(e)) throw e;
    return run();
  }
}
