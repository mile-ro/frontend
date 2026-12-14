import type { ButtonHTMLAttributes, ReactNode, Ref, UIEventHandler } from "react";
import styles from "./List.module.css";
import { cx } from "./cx";
import { Icon } from "./Icon";

/** 여러 줄을 묶는 유리 카드. 유리 시트 안에서는 plain 으로 (유리 위에 유리 금지) */
export function List({ plain, className, children, ref, onScroll }: { plain?: boolean; className?: string; children: ReactNode; ref?: Ref<HTMLDivElement>; onScroll?: UIEventHandler<HTMLDivElement> }) {
  return <div role="list" ref={ref} onScroll={onScroll} className={cx(styles.list, plain && styles.plain, className)}>{children}</div>;
}

type RowProps = ButtonHTMLAttributes<HTMLButtonElement> & { title: ReactNode; sub?: ReactNode; selected?: boolean; nav?: boolean };

/** 카드 없이 여백으로 나누는 한 줄. 선택은 오른쪽 체크 하나, 이동은 화살표 */
export function ListRow({ title, sub, selected, nav, className, type = "button", ...rest }: RowProps) {
  return (
    <div role="listitem">
      <button type={type} aria-pressed={nav ? undefined : !!selected} className={cx(styles.row, className)} {...rest}>
        <span className={styles.text}>
          <span className={styles.title}>{title}</span>
          {sub && <span className={styles.sub}>{sub}</span>}
        </span>
        {selected && <Icon name="check" size={22} className={styles.check} />}
        {nav && <Icon name="chevron" size={18} className={styles.chevron} />}
      </button>
    </div>
  );
}
