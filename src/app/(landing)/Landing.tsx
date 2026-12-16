"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMe } from "@/entities/user/api";
import { useStartSession } from "@/features/onboarding/api/use-start-session";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, ScreenLayout, useToast } from "@/shared/ui";
import styles from "./Landing.module.css";

// three.js 는 첫 화면 글자 · 버튼이 뜬 뒤에 받아요(서버에서는 그리지 않음)
const LEAVE_MS = 420; // 덮는 데 걸리는 시간(Landing.module.css .veil 과 같아요)
const LandingIsland = dynamic(() => import("./LandingIsland").then((m) => m.LandingIsland), { ssr: false });

/**
 * A1 랜딩: 밤하늘 + 눈, 가운데 3D 마일섬 위를 마일로 다섯이 돌아다녀요(LandingIsland)
 * - 들어오면 GET /api/me: 마일섬이 있으면 /map, 401(처음 온 사람) · 오류면 여기 머물러요
 * - 「내 마일섬 만들기」: 세션이 없을 때만 POST /api/sessions → /start (A02)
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

  // 「내 마일섬 만들기」: 화면이 다음 화면(A02, 종이 바탕) 색으로 덮인 뒤 넘어가서 중간에 다른 바탕이 비치지 않아요
  const [leaving, setLeaving] = useState(false);
  useEffect(() => () => setLeaving(false), []); // 뒤로 돌아오면(숨겨졌던 화면이 다시 보이면) 덮개를 걷어요
  const onCreate = async () => {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    try {
      await Promise.all([
        me.data ? null : start.mutateAsync(), // null = 세션 없음, 확인 전 · 오류여도 200 이라 그냥 불러요
        new Promise((done) => setTimeout(done, LEAVE_MS)),
      ]);
      router.push("/start");
    } catch {
      setLeaving(false);
      show("시작하지 못했어요. 다시 눌러 주세요");
    } finally {
      busy.current = false; // 성공해도 풀어요. 뒤로 돌아오면 (보존된 화면에서) 버튼이 다시 눌려야 해요
    }
  };

  return (
    <ScreenLayout
      fit
      theme="sky"
      background={<div className={styles.sky}><Snowfall /></div>}
      top={<p className={styles.brand}>마일로</p>}
      title={
        <div className={styles.title} data-leaving={leaving || undefined}>
          {/* 한 줄씩 떠올라요 (Landing.module.css .line) */}
          <h1 aria-label="크리스마스 자정, 지도 위 편지들이 열려요">
            <span className={styles.line} aria-hidden>크리스마스 자정,</span>
            <span className={styles.line} aria-hidden>지도 위 편지들이 열려요</span>
          </h1>
          <p className={styles.sub}>{"내 마일섬을 만들면\n친구들이 편지를 남겨요"}</p>
        </div>
      }
      cta={
        <>
          <div className={styles.toastAboveTwoButtons}>{toast}</div>
          <div className={styles.actions} data-leaving={leaving || undefined}>
            <Button className={styles.create} onClick={onCreate} aria-busy={leaving || undefined}>내 마일섬 만들기</Button>
            <Button variant="text" className={styles.have} onClick={() => router.push("/map")}>이미 있어요</Button>
          </div>
          <div className={styles.veil} data-on={leaving || undefined} aria-hidden />
        </>
      }
    >
      <div className={styles.stage} data-leaving={leaving || undefined}>
        <LandingIsland />
      </div>
    </ScreenLayout>
  );
}
