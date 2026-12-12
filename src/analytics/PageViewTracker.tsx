"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { maskPath, maskUrl } from "./mask-path";
import { analyticsOff, commonParams } from "./track";

/** 경로가 바뀔 때마다 page_view 한 번. `/m/<토큰>`·`/c/<id>`는 패턴으로 바꿔 보내요 */
export function PageViewTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (analyticsOff) return;
    try {
      const path = maskPath(pathname + location.search); // usePathname 에는 쿼리가 없어서 ?from= 은 location 에서 읽어요
      // set 은 이후의 모든 hit(향상된 측정의 scroll · user_engagement · 클릭 포함)에 붙어서 /m/<토큰> 이 나가지 않아요
      const page_location = location.origin + path;
      window.gtag?.("set", { page_location });
      window.gtag?.("event", "page_view", {
        ...commonParams(),
        page_location,
        page_referrer: maskUrl(document.referrer),
      });
    } catch {
      // 분석 실패는 무시해요
    }
  }, [pathname]);
  return null;
}
