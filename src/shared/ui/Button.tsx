import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./Button.module.css";
import { cx } from "./cx";
import { Icon, type IconName } from "./Icon";

type Native = ButtonHTMLAttributes<HTMLButtonElement>;
export type ButtonVariant = "primary" | "neutral" | "secondary" | "destructive" | "text";

/**
 * Primary = 화면당 하나 · Neutral = 시트 · 모달 안 확인 · Secondary = 보조
 * Destructive = 되돌릴 수 없는 확인 (관리 링크 새로 받기) · Text = 빠져나가기
 * 막힌 상태는 aria-disabled 로 (누르면 이유를 토스트로). loading 이면 누름을 무시해요
 */
export function Button({ variant = "primary", className, type = "button", loading, onClick, children, ...rest }: Native & { variant?: ButtonVariant; loading?: boolean }) {
  // loading: 스피너 + aria-busy, 누름은 무시해요 (submit 은 막고, disabled 가 아니라 포커스는 남아요)
  return (
    <button
      type={type}
      className={cx(styles.button, styles[variant], className)}
      {...rest}
      aria-busy={loading || rest["aria-busy"]}
      aria-disabled={loading || rest["aria-disabled"]}
      onClick={(e) => (loading ? e.preventDefault() : onClick?.(e))}
    >
      {loading && <span className={styles.spinner} aria-hidden />}
      {children}
    </button>
  );
}

/** 아이콘만 있는 보조 버튼 (54 · 유리 면). 스크린 리더용 이름이 꼭 필요해요 */
export function IconButton({ icon, label, className, type = "button", ...rest }: Native & { icon: IconName; label: string }) {
  return (
    <button type={type} aria-label={label} className={cx(styles.icon, className)} {...rest}>
      <Icon name={icon} size={22} />
    </button>
  );
}

/** 밤 지도 위 단 하나의 CTA. 화면 오른쪽 아래에 떠 있어요 */
export function Fab({ icon = "share", children, className, type = "button", ...rest }: Native & { icon?: IconName | null; children: ReactNode }) {
  return (
    <button type={type} className={cx(styles.fab, className)} {...rest}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}
