import { useEffect, useMemo, useState } from "react";
import type { MapPin } from "@/entities/christmas-map/model";
import { outfitOf } from "@/seasons/christmas/objects";

/** 그리기 전 · 3D 를 못 그리는 기기에서 대신 쓰는 마일로 얼굴 */
export const FALLBACK_ELF = "/seasons/christmas/milo-face.webp";
export const ISLAND_PICTURE = { width: 800, height: 760 };

type Pin = Pick<MapPin, "envelopeDesign" | "characterFaceUrl">;
const keyOf = (p: Pin) => `${outfitOf(p.envelopeDesign)}|${p.characterFaceUrl?.split("?")[0] ?? ""}`; // 얼굴 주소는 받을 때마다 뒤가 바뀌어요. 같은 파일이면 같은 그림

/**
 * 편지 모아 보기의 그림들: 편지마다 요정 한 명(친구가 넣은 얼굴 그대로) + 맨 위 섬 한 장. 3D 모형을 한 번 찍어서 그림으로 들고 있어요.
 * done 은 다 찍었거나 못 찍는 걸 알았을 때. 그 전에 저장하면 대신 그림이 들어가서 저장 버튼이 기다려요
 */
export function useElfPictures(pins: Pin[]) {
  const [shots, setShots] = useState<Record<string, string>>({});
  const [island, setIsland] = useState<string | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const key = useMemo(() => pins.map(keyOf).join("\n"), [pins]);

  useEffect(() => {
    let gone = false;
    const run = async () => {
      const [{ createElfPortraits }, { drawArrivalIsland }] = await Promise.all([
        import("@/seasons/christmas/elf-portrait"), import("@/seasons/christmas/arrival-island"),
      ]);
      if (gone) return;
      const studio = createElfPortraits();
      if (!studio) return;
      try {
        const seen = new Set<string>();
        for (const p of pins) {
          const k = keyOf(p);
          if (seen.has(k)) continue;
          seen.add(k);
          const shot = await studio.draw(outfitOf(p.envelopeDesign), p.characterFaceUrl);
          if (gone) return;
          setShots((s) => ({ ...s, [k]: shot }));
          await new Promise((r) => setTimeout(r)); // 요정이 많아도 화면이 멈추지 않게 한 명씩 쉬어 가요
        }
      } finally {
        studio.dispose();
      }
      if (!gone) setIsland(drawArrivalIsland(pins.map((p) => outfitOf(p.envelopeDesign)), ISLAND_PICTURE.width, ISLAND_PICTURE.height));
    };
    run().catch(() => {}).finally(() => { if (!gone) setDoneKey(key); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소 뒤 서명만 바뀐 같은 얼굴이면 다시 찍지 않아요
  }, [key]);

  return { elfOf: (p: Pin) => shots[keyOf(p)] ?? null, island, done: doneKey === key };
}
