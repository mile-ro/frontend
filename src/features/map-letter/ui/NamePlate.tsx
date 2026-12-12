"use client";

import { useState } from "react";
import { Icon } from "@/shared/ui";
import styles from "./NamePlate.module.css";

/**
 * 마일로 머리 위에 떠 있는 이름표 (#106). 3D 무대가 알려 주는 자리(--anchor-x/y)를 따라가요.
 * - 닉네임 단계: 이름표가 곧 입력 칸이에요. 누르면 바로 고치고(처음 누를 때 전체 선택), Enter 로 다음. 🎲 로 새 이름 뽑기
 * - 전달 단계: readOnly 로 이름만 보여 줘요
 * 한글 조합(IME)이 깨지지 않게 진짜 input 을 그대로 써요. 글자 수만큼 이름표 폭이 늘어나요
 */
export function NamePlate({ value, max, onChange, onSubmit, onRandom, rolling, readOnly }: {
  value: string;
  max?: number;
  onChange?: (v: string) => void;
  onSubmit?: () => void;
  onRandom?: () => void;
  rolling?: boolean;
  readOnly?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div className={styles.anchor}>
      <div className={styles.plate} data-focused={focused || undefined} data-rolling={rolling || undefined} data-readonly={readOnly || undefined}>
        {readOnly ? (
          <span className={styles.name}>{value}</span>
        ) : (
          <>
            <Icon name="edit" size={16} className={styles.pen} />
            <span className={styles.grow} data-value={value || "이름 짓기"}>
              <input
                aria-label="이름"
                className={styles.input}
                value={value}
                onChange={(e) => onChange?.(e.target.value)}
                onFocus={(e) => { setFocused(true); e.target.select(); }}
                onBlur={() => setFocused(false)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); onSubmit?.(); } }}
                placeholder="이름 짓기"
                maxLength={max}
                autoComplete="nickname"
                enterKeyHint="next"
                spellCheck={false}
              />
            </span>
            {focused && max && <span className={styles.count} aria-hidden>{value.length}/{max}</span>}
          </>
        )}
        {onRandom && (
          <button type="button" className={styles.dice} aria-label="랜덤 뽑기" aria-busy={rolling || undefined} onPointerDown={(e) => e.preventDefault()} onClick={onRandom}>
            <span aria-hidden>🎲</span>
          </button>
        )}
      </div>
    </div>
  );
}
