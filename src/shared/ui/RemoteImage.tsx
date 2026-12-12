"use client";

import { type ImgHTMLAttributes, useState } from "react";

const RETRY_GAP = 60_000; // 새 주소는 5분 유효해요. 1분 안에 또 깨지면 만료가 아니라 파일 문제라 다시 받지 않아요
const lastTried = new Map<string, number>(); // 파일(주소에서 ? 앞) → 마지막으로 새 주소를 받은 시각

/**
 * 짧게 유효한 S3 주소(5분)를 띄우는 <img>. 못 불러오면 onExpired 로 새 주소를 받아 오게 해요.
 * - 브라우저 안 주소(blob:) · 우리 그림(/objects/…)은 만료가 없어서 부르지 않아요
 * - 같은 파일은 1분에 한 번만 불러요. 계속 실패해도 요청이 반복되지 않아요(화면이 다시 그려져도 같아요)
 * - fallback 을 주면 못 불러올 때 깨진 그림 대신 그걸 보여요. 새 주소를 받으러 가는 동안에도 먼저 보여서,
 *   새 주소 받기가 실패해도 깨진 그림이 남지 않아요. 주소가 바뀌면(새 주소를 받아 오면) 다시 원래 그림을 불러 봐요
 * next/image 최적화(캐시)를 거치지 않아요
 */
export function RemoteImage({ src, alt, onExpired, onError, fallback, ...props }: ImgHTMLAttributes<HTMLImageElement> & {
  src: string;
  alt: string;
  onExpired?: () => void;
  fallback?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null); // 대신 그림으로 바꾼 원래 주소
  const shown = fallback && broken === src ? fallback : src;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      src={shown}
      alt={alt}
      onError={(e) => {
        onError?.(e);
        if (shown !== src) return; // 대신 그림까지 깨지면 더 하지 않아요
        const file = src.split("?")[0];
        const now = Date.now();
        if (onExpired && /^https?:/.test(src) && now - (lastTried.get(file) ?? 0) >= RETRY_GAP) {
          lastTried.set(file, now);
          onExpired();
        }
        if (fallback) setBroken(src);
      }}
    />
  );
}
