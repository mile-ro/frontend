"use client";

import { useEffect } from "react";
import { reloadOnceIfChunkError, retryOrReload } from "@/shared/lib/chunk-reload";
import { Button, ScreenLayout, ScreenTitle } from "@/shared/ui";

/** 공통 에러 화면 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reloadOnceIfChunkError(error);
  }, [error]);

  return (
    <ScreenLayout
      title={<ScreenTitle sub={"잠시 후 다시 시도해 주세요.\n계속되면 앱을 닫고 다시 열어 보세요."}>{"문제가 생겼어요"}</ScreenTitle>}
      cta={<Button onClick={() => retryOrReload(error, retry)}>다시 시도</Button>}
    />
  );
}
