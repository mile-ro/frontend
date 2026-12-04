"use client";

import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import styles from "./Field.module.css";
import { cx } from "./cx";
import { Icon, type IconName } from "./Icon";

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size">;

/** 입력: 비어 있으면 유리 면 · 입력 중 흰 면 + 레드 커서 · 비활성은 중립 채움. 글자 16px(인앱 확대 방지) */
export function TextField({ label, hint, className, id, disabled, ...rest }: InputProps & { label: string; hint?: ReactNode }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={inputId} className={styles.label}>{label}</label>
      <div className={styles.box} data-disabled={disabled || undefined}>
        <input id={inputId} disabled={disabled} className={styles.input} aria-describedby={hint ? `${inputId}-hint` : undefined} {...rest} />
      </div>
      {hint && <p id={`${inputId}-hint`} className={styles.hint}>{hint}</p>}
    </div>
  );
}

/** 지역 검색 (A07). 라벨 대신 aria-label */
export function SearchField({ className, placeholder = "동네, 구 이름", ...rest }: InputProps) {
  return (
    <div className={cx(styles.box, className)}>
      <Icon name="search" size={20} />
      <input type="search" enterKeyHint="search" aria-label={placeholder} placeholder={placeholder} className={styles.input} {...rest} />
    </div>
  );
}

/** 보조 동작 칩 ("현재 위치") */
export function Chip({ icon, children, className, type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName }) {
  return (
    <button type={type} className={cx(styles.chip, className)} {...rest}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}
