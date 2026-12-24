"use client";

import { useState } from "react";
import { Snowfall } from "@/seasons/ui/Snowfall";
import styles from "./MapLoading.module.css";

/** 꼬마전구 줄(픽셀 그림): 전선이 가운데로 처져요. [전구 왼쪽 x, 전선 높이 y, 색] */
const BULBS = [[2, 1, "#ff6b5e"], [11, 3, "var(--gold)"], [20, 4, "#6fcf8e"], [29, 5, "#7fc4ff"], [38, 4, "var(--gold)"], [47, 3, "#ff6b5e"], [56, 1, "#6fcf8e"]] as const;
const WIRE = "M0 0h2v1h-2zM2 1h5v1h-5zM7 2h4v1h-4zM11 3h7v1h-7zM18 4h9v1h-9zM27 5h7v1h-7zM34 4h9v1h-9zM43 3h7v1h-7zM50 2h4v1h-4zM54 1h5v1h-5zM59 0h2v1h-2z";

/**
 * 마일섬을 불러오는 동안 덮는 밤하늘: 눈 + 금빛 「LOADING」 + 차례로 켜지는 꼬마전구 줄. 글자 · 시계 · 섬이 따로따로 튀어나오지 않게 해요.
 * now: 글자를 기다리지 않고 바로 보여요. 덮자마자 화면이 멈추는 곳(/map/open)에서는 늦게 나오는 글자가 안 보여요
 * done 이 되면 서서히 걷히고 DOM 에서 빠져요. 금방 끝나면 글자가 나오기 전에 걷혀서 깜빡이지 않아요
 */
export function MapLoading({ done, now = false }: { done: boolean; now?: boolean }) {
  const [gone, setGone] = useState(done); // 처음부터 done 이면 걷힐 것도 없어서 아예 그리지 않아요
  if (gone) return null;
  return (
    <div
      className={styles.cover}
      data-done={done || undefined}
      role="status"
      aria-label={done ? undefined : "마일섬을 불러오는 중"}
      onTransitionEnd={(e) => { if (done && e.target === e.currentTarget) setGone(true); }}
    >
      <Snowfall />
      <div className={styles.center} data-now={now || undefined} aria-hidden>
        <p className={styles.text}>LOADING</p>
        <svg className={styles.bulbs} viewBox="0 0 61 13" width={183} height={39} shapeRendering="crispEdges">
          <path d={WIRE} fill="#5c7f93" />
          {BULBS.map(([x, y, color], i) => (
            <g key={x} className={styles.bulb} style={{ color, animationDelay: `${i * 0.16}s` }}>
              <path d={`M${x + 1} ${y + 1}h1v1h-1z`} fill="#9db8c6" />
              <path d={`M${x} ${y + 2}h3v4h-3zM${x + 1} ${y + 6}h1v1h-1z`} fill="currentColor" />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
