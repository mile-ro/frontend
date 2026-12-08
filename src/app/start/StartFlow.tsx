"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import { sidoOf } from "@/analytics/events";
import { saveRecent } from "@/entities/sigungu/lib/recent";
import { useMe } from "@/entities/user/api";
import { createMapErrorMessage, useCreateMap } from "@/features/onboarding/api/use-create-map";
import { MapLocationStep } from "@/features/onboarding/ui/MapLocationStep";
import { MapNameStep } from "@/features/onboarding/ui/MapNameStep";
import { ApiError } from "@/shared/api/http";

type Step = "name" | "location";

/**
 * /start = A02 내 이름 → A07 내 위치 → 마일맵 만들기 → /map?new=1 (C00 관리 링크 저장 시트)
 * 단계 · 이름 · 고른 지역은 이 컴포넌트 상태예요(저장 전 입력). 뒤로 가도 그대로 남아요.
 * 이미 마일맵이 있는 사람은 /map 으로 보내요(마일맵 두 개 방지). 401(처음 온 사람)이나 오류면 그대로 머물러요.
 */
export function StartFlow() {
  const router = useRouter();
  const me = useMe();
  const create = useCreateMap();
  const busy = useRef(false); // isPending 은 다음 렌더에야 바뀌어서, 빠른 두 번 누름은 ref 로 막아요
  const started = useRef(false); // 뒤로 갔다 다시 「다음」을 눌러도 시작은 한 번만 세요
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState("");
  const [code, setCode] = useState<string | null>(null);

  const hasMap = Boolean(me.data?.milemapId);
  useEffect(() => {
    if (hasMap && !create.isSuccess) router.replace("/map");
  }, [hasMap, create.isSuccess, router]);

  // 단계마다 history 한 칸: 안드로이드 뒤로 키가 A07 에서 A02 로 돌아오게 해요
  useEffect(() => {
    const sync = () => setStep(window.history.state?.startStep === "location" ? "location" : "name");
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  if (step === "location") {
    return (
      <MapLocationStep
        name={name}
        code={code}
        onCodeChange={setCode}
        creating={create.isPending}
        onBack={() => window.history.back()}
        onCreate={async (sigunguCode, showError) => {
          if (busy.current) return;
          busy.current = true;
          try {
            await create.mutateAsync({ name, sigunguCode });
            saveRecent(sigunguCode);
            track("map_create_done", { sido: sidoOf(sigunguCode) });
            router.replace("/map?new=1");
          } catch (e) {
            busy.current = false;
            if (e instanceof ApiError && e.code === "MAILBOX_ALREADY_EXISTS") return router.replace("/map");
            showError(createMapErrorMessage(e));
          }
        }}
      />
    );
  }

  return (
    <MapNameStep
      name={name}
      onNameChange={setName}
      onNext={(value) => {
        setName(value);
        if (!started.current) track("map_create_start");
        started.current = true;
        window.history.pushState({ startStep: "location" }, "");
        setStep("location");
      }}
      onBack={() => (window.history.length > 1 ? router.back() : router.replace("/"))}
    />
  );
}
