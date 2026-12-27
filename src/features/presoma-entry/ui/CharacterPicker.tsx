"use client";

import { useState } from "react";
import { PLACES, placeOf, seatOf, type PlaceId, type SeatCode } from "@/entities/presoma/model";
import { MiloFace } from "@/seasons/ui/MiloFace";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { Button, List, ListRow, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import styles from "./Presoma.module.css";

/** S1: 팀 → 이름 → 캐릭터 확인. 이미 만든 이름(taken)은 고를 수 없어요 */
export function CharacterPicker({ taken, error, onCreate }: { taken: ReadonlyMap<SeatCode, string>; error: string | null; onCreate: (seat: SeatCode) => void }) {
  const [placeId, setPlaceId] = useState<PlaceId | null>(null);
  const [seat, setSeat] = useState<SeatCode | null>(null);
  useBackToClose(placeId !== null, () => setPlaceId(null));
  useBackToClose(seat !== null, () => setSeat(null));

  if (seat) {
    const place = placeOf(seat);
    const outfit = place.id === "mt" ? "산타" : place.id === "st" ? "루돌프" : "요정";
    return (
      <ScreenLayout
        theme="sky"
        top={<TopBar onBack={() => window.history.back()} />}
        title={<ScreenTitle center sub={`${outfit} 옷을 입고 나타나요`}>{`${place.team}의 ${seatOf(seat)!.nickname}`}</ScreenTitle>}
        cta={<Button onClick={() => onCreate(seat)}>캐릭터 만들기</Button>}
      >
        <div className={styles.face} style={{ background: place.color }}><MiloFace size={128} /></div>
        {error && <p role="alert" className={styles.note}>{error}</p>}
      </ScreenLayout>
    );
  }

  const place = PLACES.find((p) => p.id === placeId);
  return (
    <ScreenLayout
      theme="sky"
      top={place && <TopBar onBack={() => window.history.back()} />}
      title={<ScreenTitle sub={place ? "본인 이름을 골라 주세요" : "어느 팀인지 골라 주세요"}>{place ? place.team : "나를 찾아\n캐릭터 만들기"}</ScreenTitle>}
    >
      <List>
        {place
          ? place.seats.map((s) => (
              <ListRow key={s.code} nav title={s.nickname} sub={taken.has(s.code) ? "이미 만들었어요" : s.role} disabled={taken.has(s.code)} className={styles.row} onClick={() => setSeat(s.code)} />
            ))
          : PLACES.map((p) => (
              <ListRow key={p.id} nav title={p.team} sub={p.num ? `부스 ${p.num} · ${p.name}` : undefined} onClick={() => setPlaceId(p.id)} />
            ))}
      </List>
      {place && <p className={styles.note}>내 이름을 이미 만들었다면 카톡 「나와의 채팅」의 관리 링크로 들어와 주세요</p>}
      {error && <p role="alert" className={styles.note}>{error}</p>}
    </ScreenLayout>
  );
}
