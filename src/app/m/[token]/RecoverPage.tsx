"use client";

import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { isUnusableLink, useOpenWithToken } from "@/features/manage-link/api/use-open-with-token";
import { ManageLinkEntry } from "@/features/manage-link/ui/ManageLinkEntry";
import { isPresomaCharacter } from "@/features/presoma-entry/api/use-roster";
import { Button, ScreenLayout, ScreenTitle } from "@/shared/ui";

type View = "opening" | "unusable" | "failed";

/**
 * 주소의 토큰으로 바로 열어 봐요(한 번만 · 개발 모드의 이중 실행도 막아요). 쓸 수 없는 링크면 C10-b 에서
 * 가장 최근 관리 링크를 붙여넣어 다시 열 수 있어요. 토큰은 저장하거나 화면에 보여 주지 않아요.
 * 다시 열 때도 화면이 바뀌지 않게 view 를 따로 들고 있어요(입력한 링크가 사라지면 안 돼요).
 */
export function RecoverPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const open = useOpenWithToken();
  const [view, setView] = useState<View>("opening");
  const [retried, setRetried] = useState(false);
  const started = useRef(false);
  const lastToken = useRef(token); // 마지막으로 보낸 토큰. 「다시 열기」는 붙여넣은 링크로 다시 보내요
  const { mutate } = open;

  const run = useCallback((t: string) => {
    lastToken.current = t;
    mutate(t, {
      onSuccess: async ({ milemapId }) => {
        track("manage_recover", { ok: true });
        if (await isPresomaCharacter(milemapId)) return router.replace("/presoma"); // 프리소마 캐릭터(개발 서버 전용)
        // 인앱에서 저장하러 넘어왔으면(?to=letters) 편지 모아 보기로 바로 가요. 아직 못 가는 상태면 그 화면이 /map 으로 보내요
        const toLetters = new URLSearchParams(window.location.search).get("to") === "letters";
        router.replace(toLetters ? "/map/letters" : "/map?recovered=1");
      },
      onError: (e) => {
        track("manage_recover", { ok: false });
        setView(isUnusableLink(e) ? "unusable" : "failed");
      },
    });
  }, [mutate, router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run(token);
  }, [token, run]);

  if (view === "unusable") {
    return (
      <ManageLinkEntry
        title={"만료된\n링크예요"}
        sub="가장 최근 링크로 열어 주세요"
        onOpen={(t) => { setRetried(true); run(t); }}
        opening={open.isPending}
        error={retried && !open.isPending ? "열 수 없는 링크예요. 카톡 나와의 채팅에서 가장 최근 링크를 찾아봐요" : null}
        secondaryLabel="처음으로"
        onSecondary={() => router.replace("/")}
      />
    );
  }
  if (view === "failed") { // 서버에 닿지 못함 (5xx · 네트워크)
    return (
      <ScreenLayout
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{"내 마일섬을\n불러오지 못했어요"}</ScreenTitle>}
        cta={<Button onClick={() => { setView("opening"); run(lastToken.current); }}>다시 열기</Button>}
      />
    );
  }
  return <ScreenLayout />; // 여는 중. 성공하면 바로 /map 으로 넘어가요
}
