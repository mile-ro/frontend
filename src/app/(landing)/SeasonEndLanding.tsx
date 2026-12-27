"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/entities/user/api";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { Button, PixelIcon, ScreenLayout } from "@/shared/ui";
import styles from "./SeasonEndLanding.module.css";

// three.js 는 글자 · 버튼이 뜬 뒤에 받아요(서버에서는 그리지 않음)
const SeasonEndIsland = dynamic(() => import("./SeasonEndIsland").then((m) => m.SeasonEndIsland), { ssr: false });

/**
 * 시즌 종료 첫 화면. 섬 만들기를 닫고 받은 편지를 보는 길만 남겨요. 시즌 중 첫 화면(Landing)은 그대로 두고 page.tsx 에서 골라요
 * - 들어오면 GET /api/me: 마일섬이 있으면 /map, 401 · 오류면 여기 머물러요
 * - 「받은 편지 보기」: /map (세션이 없으면 관리 링크 붙여넣기 화면)
 * - 편지 수 · 쓴 사람 수는 운영 DB 에서 센 값이에요(12/19 ~ 12/24 에 만든 마일섬 기준). 더 늘지 않아서 글자로 넣었어요
 */
export function SeasonEndLanding() {
  const router = useRouter();
  const me = useMe();
  const hasMap = Boolean(me.data?.milemapId);
  useEffect(() => {
    if (hasMap) router.replace("/map");
  }, [hasMap, router]);

  return (
    <ScreenLayout
      fit
      theme="sky"
      background={<div className={styles.sky}><Snowfall /></div>}
      top={<p className={styles.brand}>마일로</p>}
      title={
        <div className={styles.title}>
          <h1>{"편지를 모두\n전해 드렸어요"}</h1>
          <p className={styles.sub}>
            1,104명이 쓴 편지 <b>1,490통</b>이<br />
            12월 25일 0시에 함께 열렸어요.<br />
            마음을 나눠 줘서 고마워요.
          </p>
        </div>
      }
      cta={
        <div className={styles.actions}>
          <p className={styles.next}><PixelIcon name="mail" size={16} />마일로가 다음 편지를 준비하고 있어요</p>
          <Button onClick={() => router.push("/map")}>받은 편지 보기</Button>
          <p className={styles.note}>카톡에 저장한 관리 링크로 열 수 있어요</p>
        </div>
      }
    >
      <div className={styles.stage}>
        <SeasonEndIsland />
      </div>
    </ScreenLayout>
  );
}
