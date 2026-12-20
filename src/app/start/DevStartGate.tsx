"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useMe } from "@/entities/user/api";

const PROD_START = "https://milero.kr/start?utm_source=dev"; // dev 에서 넘어온 사람 수를 GA 에서 세요
const KEY = "milo:tester";

/** `/start?tester=1` 로 한 번 들어온 브라우저는 계속 dev 에서 만들 수 있어요 */
function isTester(): boolean {
  if (new URLSearchParams(window.location.search).get("tester") === "1") return true;
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false; // 저장소가 막힌 브라우저는 주소에 tester=1 이 있을 때만 테스터로 봐요
  }
}
/** 운영을 실수로 dev 설정으로 빌드해도(Dockerfile 기본값이 dev) 자기 자신으로 계속 보내지 않게 해요 */
const isProdHost = () => window.location.hostname === new URL(PROD_START).hostname;
const subscribe = () => () => {};

/**
 * dev 서버에 잘못 들어온 사용자가 여기서 마일섬을 만들지 않게 운영 주소로 보내요.
 * 마일섬 만들기는 모두 /start 를 거쳐서 여기만 막아요. 이미 dev 에 만든 마일섬과 그 편지는 그대로 열려요.
 */
export function DevStartGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const tester = useSyncExternalStore(subscribe, isTester, () => false);
  const prodHost = useSyncExternalStore(subscribe, isProdHost, () => false);
  // 응답을 못 받으면 마일섬이 있는지 알 수 없어서 보내지 않아요. isError 로 보면 StartFlow 가 다시 부르는 동안 풀려서 화면이 사라졌다 뜨기를 반복해요
  const unknown = me.data === undefined && me.errorUpdateCount > 0;
  const stay = prodHost || tester || unknown || Boolean(me.data?.milemapId); // dev 에 마일섬이 있으면 StartFlow 가 /map 으로 보내요
  const leave = !stay && me.data !== undefined;

  useEffect(() => {
    if (!tester) return;
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // 저장 못 해도 이번 화면은 그대로 써요
    }
  }, [tester]);

  useEffect(() => {
    if (leave) window.location.replace(PROD_START);
  }, [leave]);

  return stay ? children : null;
}
