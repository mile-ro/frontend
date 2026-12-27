"use client";
import { useEffect, useRef } from "react";
import { PLACES, type PlaceId, type PresomaActor, type SeatCode } from "@/entities/presoma/model";

export type PresomaSceneProps = {
  actors: PresomaActor[];
  focusPlace: PlaceId | null;
  focusSeat: SeatCode | null;
  onFocusPlace: (place: PlaceId | null) => void;
  onFocusSeat: (seat: SeatCode | null) => void;
  envelope?: "sealed" | "open" | null; // 다가간 캐릭터 아래 3D 봉투
  shake?: number; // 바뀔 때마다 봉투가 부들부들 떨어요
  deliverTo?: { seat: SeatCode; nonce: number } | null; // nonce 가 바뀌면 봉투가 그 자리로 날아가요
  onReady?: () => void; // 처음 화면에 그려졌을 때(3D 를 못 그릴 때도)
  onFlatChange?: (flat: boolean) => void; // 3D 를 못 그리면 true
};

/** 행사장 3D 섬. 카메라 · 라벨 · 캐릭터 표시만 맡고 편지 상태는 props 로만 받아요. 부모를 꽉 채워요 */
export function PresomaScene({ onReady }: PresomaSceneProps) {
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; });
  useEffect(() => { ready.current?.(); }, []);
  return <div role="img" aria-label={`프리소마 1기 성과공유회 행사장, 장소 ${PLACES.length}곳`} style={{ position: "absolute", inset: 0 }} />;
}
