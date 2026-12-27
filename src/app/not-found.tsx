"use client";

import { useRouter } from "next/navigation";
import { publicEnv } from "@/shared/config/public-env";
import { Button, ScreenLayout, ScreenTitle } from "@/shared/ui";
import styles from "./not-found.module.css";
import { MiloFace } from "@/seasons/ui/MiloFace";

/** 같은 사이트 안에서 뒤로 갈 수 있나. Navigation API(같은 사이트 기록만 셈) 가 없으면 직전 페이지가 우리 사이트인지로 */
function canGoBackInSite() {
  const nav = (window as unknown as { navigation?: { canGoBack: boolean } }).navigation;
  if (nav) return nav.canGoBack;
  return document.referrer.startsWith(window.location.origin);
}
/**
 * E1 404 (Figma E: 기타). 없는 마일섬(/c/[mapId]) · 잘못된 주소. 관리 링크 붙여넣기(D1 · D3)와 같은 밤하늘 + 시무룩한 픽셀 마일로(#124).
 * 「이전으로」는 이 사이트 안에 뒤로 갈 곳이 없으면(링크로 바로 들어옴) 첫 화면으로 가요.
 * history.length 는 쓰지 않아요: 인앱 브라우저는 링크로 바로 들어와도 1보다 커서, 뒤로 가면 사이트 밖으로 나가요
 */
export default function NotFound() {
  const router = useRouter();
  const back = () => (canGoBackInSite() ? router.back() : router.replace("/"));
  return (
    <ScreenLayout
      theme="sky"
      top={<MiloFace size={112} className={styles.art} />}
      title={<ScreenTitle center sub="주소가 바뀌었거나 지워진 마일섬일 수 있어요.">{"찾을 수 없는\n페이지예요"}</ScreenTitle>}
      cta={
        <>
          <Button onClick={back}>이전으로</Button>
          <div className={styles.links}>
            <Button variant="text" onClick={() => router.push("/map")}>관리 링크로 열기</Button>
            <Button variant="text" onClick={() => router.push("/")}>{publicEnv.seasonEnded ? "처음으로" : "내 마일섬 만들기"}</Button>
          </div>
        </>
      }
    />
  );
}
