"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./Toast.module.css";
import { Icon, type IconName } from "./Icon";

type ToastOptions = {
  done?: boolean; // 완료 결과 → 체크 아이콘
  error?: boolean; // 오류 → 느낌표 아이콘, 5초 동안
  icon?: IconName | null; // 아이콘만 바꿀 때. null 이면 아이콘 없이
};
type ToastData = { message: string } & ToastOptions;
const ERROR_MS = 5000; // 오류는 읽을 시간을 더 줘요

/**
 * 토스트 한 줄 (Figma Toast). 밝은 화면은 Light(Glass Strong), 밤 지도 · 밤하늘 위는 Night(Night Glass)로 떠요.
 * 따로 고르지 않고, 토스트를 그린 자리의 data-theme 를 따라가요 (지도 위 시트 안이면 Light).
 * 아이콘은 icon 으로 바꿀 수 있어요. 안 주면 done → 체크(초록), error → 느낌표, 그 밖엔 없음
 */
export function Toast({ message, done, error, icon }: ToastData) {
  const name = icon === undefined ? (done ? "check" : error ? "alert" : null) : icon;
  return (
    <div className={styles.toast} data-icon={name ?? undefined} role={error ? "alert" : undefined}>
      {name && <Icon name={name} size={20} />}
      <span>{message}</span>
    </div>
  );
}

/**
 * const { toast, show } = useToast(); → show("관리용 링크를 복사했어요", { done: true }) · show("…", { icon: "copy" })
 * toast 를 화면에 한 번 렌더해 두면 2.5초(오류는 { error: true } 로 5초) 뒤 사라져요. 스크린 리더에도 읽혀요.
 */
export function useToast(duration = 2500) {
  const [data, setData] = useState<(ToastData & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((message: string, o: ToastOptions = {}) => {
    clearTimeout(timer.current);
    setData({ message, ...o, key: Date.now() });
    timer.current = setTimeout(() => setData(null), o.error ? Math.max(duration, ERROR_MS) : duration);
  }, [duration]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const toast = (
    <div className={styles.wrap} role="status" aria-live="polite">
      {data && <Toast key={data.key} message={data.message} done={data.done} error={data.error} icon={data.icon} />}
    </div>
  );
  return { toast, show };
}
