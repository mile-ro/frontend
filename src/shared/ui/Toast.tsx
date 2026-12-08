"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./Toast.module.css";
import { cx } from "./cx";
import { Icon } from "./Icon";

export type ToastTheme = "light" | "night";
type ToastData = { message: string; done?: boolean; error?: boolean };
const ERROR_MS = 5000; // 오류는 읽을 시간을 더 줘요

/** 메시지 한 줄. 체크 아이콘은 "완료" 결과일 때만 (done) */
export function Toast({ message, done, error, theme = "light" }: ToastData & { theme?: ToastTheme }) {
  return (
    <div className={cx(styles.toast, styles[theme])} role={error ? "alert" : undefined}>
      {done && <Icon name="check" size={18} />}
      <span>{message}</span>
    </div>
  );
}

/**
 * const { toast, show } = useToast("night"); → show("내 마일맵을 찾았어요", { done: true })
 * toast 를 화면에 한 번 렌더해 두면 2.5초(오류는 { error: true } 로 5초) 뒤 사라져요. 스크린 리더에도 읽혀요.
 */
export function useToast(theme: ToastTheme = "light", duration = 2500) {
  const [data, setData] = useState<(ToastData & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((message: string, o: { done?: boolean; error?: boolean } = {}) => {
    clearTimeout(timer.current);
    setData({ message, done: o.done, error: o.error, key: Date.now() });
    timer.current = setTimeout(() => setData(null), o.error ? Math.max(duration, ERROR_MS) : duration);
  }, [duration]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const toast = (
    <div className={styles.wrap} role="status" aria-live="polite">
      {data && <Toast key={data.key} message={data.message} done={data.done} error={data.error} theme={theme} />}
    </div>
  );
  return { toast, show };
}
