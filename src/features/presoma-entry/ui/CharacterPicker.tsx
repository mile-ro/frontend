/* eslint-disable @next/next/no-img-element -- 작은 고정 그림이라 next/image 최적화가 필요 없어요 */
"use client";

import { useState, type CSSProperties } from "react";
import { PLACES, fullName, placeOf, portraitOf, type PlaceId, type SeatCode } from "@/entities/presoma/model";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import styles from "./CharacterPicker.module.css";

const team = (color: string) => ({ "--team": color }) as CSSProperties;

/** S1: 부스 → 이름 → 캐릭터 확인. 부스와 캐릭터는 3D 행사장과 같은 모양이에요. 이미 만든 이름(taken)은 고를 수 없어요 */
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
        title={<ScreenTitle center sub={`${outfit} 옷을 입고 나타나요`}>{fullName(seat)}</ScreenTitle>}
        cta={<Button onClick={() => onCreate(seat)}>캐릭터 만들기</Button>}
      >
        <div className={styles.stage}>
          <img src={portraitOf(seat)} width={240} height={280} alt="" className={styles.hero} />
        </div>
        {error && <p role="alert" className={styles.note}>{error}</p>}
      </ScreenLayout>
    );
  }

  const place = PLACES.find((p) => p.id === placeId);
  if (place) {
    return (
      <ScreenLayout theme="sky" top={<TopBar onBack={() => window.history.back()} />} title={<ScreenTitle sub="본인 이름을 골라 주세요">{place.team}</ScreenTitle>}>
        <ul className={styles.people}>
          {place.seats.map((s) => {
            const made = taken.has(s.code);
            return (
              <li key={s.code}>
                <button type="button" className={styles.person} disabled={made} onClick={() => setSeat(s.code)}>
                  <img src={portraitOf(s.code)} width={120} height={140} alt="" />
                  <span className={styles.name}>{s.nickname}</span>
                  <span className={styles.role}>{made ? "이미 만들었어요" : s.role}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className={styles.note}>{"이미 만들었다면 카톡 「나와의 채팅」에\n보낸 링크로 들어와 주세요"}</p>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout theme="sky" title={<ScreenTitle sub="어느 팀인지 골라 주세요">{"나를 찾아\n캐릭터 만들기"}</ScreenTitle>}>
      <ul className={styles.booths}>
        {PLACES.map((p) => (
          <li key={p.id}>
            <button type="button" className={styles.booth} style={team(p.color)} onClick={() => setPlaceId(p.id)}>
              <span className={styles.awning} aria-hidden />
              <img src={portraitOf(p.seats[0].code)} width={72} height={84} alt="" className={styles.keeper} />
              <span className={styles.sign}>
                {p.num && <b className={styles.num}>{p.num}</b>}
                <span className={styles.signText}>
                  <span className={styles.name}>{p.team}</span>
                  {p.num && <span className={styles.service}>{p.name}</span>}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className={styles.note}>{error}</p>}
    </ScreenLayout>
  );
}
