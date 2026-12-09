import styles from "./LinkBox.module.css";
import { Icon } from "./Icon";

const LABEL = { share: "공유 링크", manage: "나만 보기" } as const;

/**
 * 관리 링크와 공유 링크는 이 모양으로만 보여 줘요 (docs/ARCHITECTURE.md §3-1).
 * 관리 링크는 「나만 보기」 라벨로 구분해요(Figma A5). 한 화면에 둘을 같이 두지 않아요. url 은 화면용으로 줄인 값이어도 돼요.
 */
export function LinkBox({ kind, url, onCopy }: { kind: keyof typeof LABEL; url: string; onCopy?: () => void }) {
  return (
    <div className={styles.box}>
      <div className={styles.text}>
        {LABEL[kind] && <span className={styles.label}>{LABEL[kind]}</span>}
        <span className={styles.url}>{url}</span>
      </div>
      {onCopy && (
        <button type="button" className={styles.copy} onClick={onCopy} aria-label={`${kind === "manage" ? "관리 링크" : "공유 링크"} 복사`}>
          <Icon name="copy" size={20} />
        </button>
      )}
    </div>
  );
}
