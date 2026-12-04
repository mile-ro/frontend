"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMe } from "@/entities/user/api";
import { MapNameStep } from "@/features/onboarding/ui/MapNameStep";

type Step = "name" | "location";

/**
 * /start = A02 마일맵 이름 → A07 내 마일맵 위치(#17). 단계와 이름은 이 컴포넌트 상태예요(저장 전 입력).
 * 이미 마일맵이 있는 사람은 /map 으로 보내요(마일맵 두 개 방지). 401(처음 온 사람)이나 오류면 그대로 머물러요.
 */
export function StartFlow() {
  const router = useRouter();
  const me = useMe();
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState("");

  const hasMap = Boolean(me.data?.milemapId);
  useEffect(() => {
    if (hasMap) router.replace("/map");
  }, [hasMap, router]);

  if (step === "location") {
    // TODO(#17): A07 위치 고르기에서 { name, sigunguCode } 로 POST /api/milemaps
    return <main>A07 내 마일맵 위치</main>;
  }

  return (
    <MapNameStep
      name={name}
      onNameChange={setName}
      onNext={(value) => {
        setName(value);
        setStep("location");
      }}
      onBack={() => (window.history.length > 1 ? router.back() : router.replace("/"))}
    />
  );
}
