"use client";
import { useState } from "react";
import { PLACES, type PlaceId, type SeatCode } from "@/entities/presoma/model";
import { PresomaScene, type PresomaSceneProps } from "@/features/presoma-map/ui/PresomaScene";

const LATER: SeatCode[] = ["b23", "b30", "b52", "b63"]; // 「캐릭터 추가」로 등장 연출 확인
const EXAMPLE = PLACES.flatMap((p) => p.seats).map((s, i) => ({ seat: s.code, letterCount: (i * 7 + 3) % 4, mine: s.code === "b31" }));

export function PresomaPreview() {
  const [focusPlace, setFocusPlace] = useState<PlaceId | null>(null);
  const [focusSeat, setFocusSeat] = useState<SeatCode | null>(null);
  const [envelope, setEnvelope] = useState<PresomaSceneProps["envelope"]>(null);
  const [shake, setShake] = useState(0);
  const [deliverTo, setDeliverTo] = useState<PresomaSceneProps["deliverTo"]>(null);
  const [added, setAdded] = useState(0);
  const [flat, setFlat] = useState(false);
  const [shown, setShown] = useState(true); // 나갔다 들어오기(메모리) 확인
  return (
    <main data-theme="map" style={{ position: "fixed", inset: 0, maxWidth: "none" /* 데스크톱에서 시안처럼 화면 전체 */, background: "#081b29", color: "#fffaf0" }}>
      {shown && (
        <PresomaScene
          actors={EXAMPLE.filter((a) => !LATER.slice(added).includes(a.seat))}
          focusPlace={focusPlace}
          focusSeat={focusSeat}
          onFocusPlace={(place) => { setFocusPlace(place); setFocusSeat(null); }}
          onFocusSeat={setFocusSeat}
          envelope={envelope}
          shake={shake}
          deliverTo={deliverTo}
          onFlatChange={setFlat}
        />
      )}
      <div style={{ position: "absolute", right: 8, bottom: 4, display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 4, fontSize: 12 }}>
        <button type="button" onClick={() => setShown((v) => !v)}>{shown ? "장면 끄기" : "장면 켜기"}</button>
        <output>{flat ? "3D 불가 · " : ""}{focusSeat ?? focusPlace ?? "전체"}</output>
        <button type="button" onClick={() => setEnvelope((e) => (e === null ? "sealed" : e === "sealed" ? "open" : null))}>봉투 {envelope ?? "없음"}</button>
        <button type="button" onClick={() => setShake((n) => n + 1)}>흔들기</button>
        <button type="button" disabled={!focusSeat} onClick={() => focusSeat && setDeliverTo((d) => ({ seat: focusSeat, nonce: (d?.nonce ?? 0) + 1 }))}>전달</button>
        <button type="button" disabled={added >= LATER.length} onClick={() => setAdded((n) => n + 1)}>캐릭터 추가</button>
      </div>
    </main>
  );
}
