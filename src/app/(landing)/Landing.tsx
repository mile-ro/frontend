"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useMe } from "@/entities/user/api";
import { useStartSession } from "@/features/onboarding/api/use-start-session";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, ScreenLayout, ScreenTitle, useToast } from "@/shared/ui";
import styles from "./Landing.module.css";

/**
 * A1 랜딩 (밤하늘 + 눈, Figma 3293:49421). 가운데 사진은 아직 코드에 없어 비워 둬요
 * - 들어오면 GET /api/me: 마일맵이 있으면 /map, 401(처음 온 사람) · 오류면 여기 머물러요
 * - 「내 마일맵 만들기」: 세션이 없을 때만 POST /api/sessions → /start (A02)
 * - 「이미 있어요」: /map (세션이 있으면 C03, 없으면 C09 관리 링크로 열기)
 */
export function Landing() {
  const router = useRouter();
  const me = useMe();
  const start = useStartSession();
  const { toast, show } = useToast();
  const busy = useRef(false); // isPending 는 다음 렌더에야 바뀌어서, 빠른 두 번 누름은 ref 로 막아요

  const hasMap = Boolean(me.data?.milemapId);
  useEffect(() => {
    if (hasMap) router.replace("/map");
  }, [hasMap, router]);

  const onCreate = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (!me.data) await start.mutateAsync(); // null = 세션 없음, 확인 전 · 오류여도 200 이라 그냥 불러요
      router.push("/start");
    } catch {
      show("시작하지 못했어요. 다시 눌러 주세요");
    } finally {
      busy.current = false; // 성공해도 풀어요. 뒤로 돌아오면 (보존된 화면에서) 버튼이 다시 눌려야 해요
    }
  };

  return (
    <ScreenLayout
      theme="sky"
      background={<Snowfall />}
      top={<p className={styles.brand}>마일로</p>}
      title={
        <ScreenTitle hero center sub={"내 마일맵을 만들면\n친구들이 편지를 남겨요"}>
          {"크리스마스 자정,\n지도 위 편지들이 열려요"}
        </ScreenTitle>
      }
      cta={
        <>
          <div className={styles.toastAboveTwoButtons}>{toast}</div>
          <Button onClick={onCreate} aria-busy={start.isPending || undefined}>내 마일맵 만들기</Button>
          <Button variant="text" onClick={() => router.push("/map")}>이미 있어요</Button>
        </>
      }
    />
  );
}
