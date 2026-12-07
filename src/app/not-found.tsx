"use client";

import { useRouter } from "next/navigation";
import { Button, ScreenLayout, ScreenTitle } from "@/shared/ui";

/** 없는 마일맵(/c/[mapId]) 등 */
export default function NotFound() {
  const router = useRouter();
  return (
    <ScreenLayout
      title={<ScreenTitle sub={"주소가 바뀌었거나 지워진 마일맵일 수 있어요."}>{"찾을 수 없는 페이지예요"}</ScreenTitle>}
      cta={
        <>
          <Button onClick={() => router.push("/")}>내 마일맵 만들기</Button>
          <Button variant="text" onClick={() => router.push("/map")}>관리 링크로 열기</Button>
        </>
      }
    />
  );
}
