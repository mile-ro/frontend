"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button, ScreenLayout, ScreenTitle } from "@/shared/ui";
import styles from "./not-found.module.css";

/**
 * E1 404 (Figma E: 기타). 없는 마일맵(/c/[mapId]) · 잘못된 주소.
 * 「이전으로」는 뒤로 갈 곳이 없으면(링크로 바로 들어옴) 첫 화면으로 가요
 */
export default function NotFound() {
  const router = useRouter();
  const back = () => (window.history.length > 1 ? router.back() : router.replace("/"));
  return (
    <ScreenLayout
      top={<Image src="/seasons/christmas/milo-sad.webp" alt="" width={98} height={86} className={styles.art} priority />}
      title={<ScreenTitle center sub="주소가 바뀌었거나 지워진 마일맵일 수 있어요.">{"찾을 수 없는\n페이지예요"}</ScreenTitle>}
      cta={
        <>
          <Button onClick={back}>이전으로</Button>
          <div className={styles.links}>
            <Button variant="text" onClick={() => router.push("/map")}>관리 링크로 열기</Button>
            <Button variant="text" onClick={() => router.push("/")}>내 마일맵 만들기</Button>
          </div>
        </>
      }
    />
  );
}
