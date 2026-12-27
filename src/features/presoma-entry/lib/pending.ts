import { useSyncExternalStore } from "react";
import type { SeatCode } from "@/entities/presoma/model";

/** 섬은 만들었는데 명부 등록이 안 끝났을 때 다시 시도하려고 남겨요. 관리 링크는 넣지 않아요 */
export type Pending = { seat: SeatCode; milemapId: string };
const KEY = "milo:presoma";

const subscribe = () => () => {};
function read() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** 저장해 둔 값. 글자 그대로를 스냅샷으로 써서 다시 들어올 때마다 새로 읽어요 */
export function usePending(): Pending | null {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  try {
    return JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
}

export function writePending(pending: Pending) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // 저장이 막힌 브라우저는 화면 상태로만 들고 있어요
  }
}
