import { useSyncExternalStore } from "react";
import type { SeatCode } from "@/entities/presoma/model";

/** 섬은 만들었는데 명부 등록이 안 끝났을 때 다시 시도하려고 남겨요. 관리 링크는 여기 말고 LINK_KEY 로 이 탭에만 둬요 */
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

/**
 * 아직 챙기지 못한 관리 링크. 카톡 새 창이 막힌 브라우저는 이 화면이 카카오 페이지로 바뀌어서, 뒤로 돌아왔을 때 다시 보여 주려고 남겨요.
 * 이 탭을 닫으면 사라지는 sessionStorage 에만 두고, 링크 카드를 닫으면 바로 지워요.
 */
const LINK_KEY = "milo:presoma-link";

function readLink() {
  try {
    return sessionStorage.getItem(LINK_KEY);
  } catch {
    return null;
  }
}

export const useUnsavedLink = () => useSyncExternalStore(subscribe, readLink, () => null);

export function writeUnsavedLink(manageUrl: string | null) {
  try {
    if (manageUrl) sessionStorage.setItem(LINK_KEY, manageUrl);
    else sessionStorage.removeItem(LINK_KEY);
  } catch {
    // 저장이 막힌 브라우저는 화면 상태로만 들고 있어요
  }
}
