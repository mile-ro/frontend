"use client";

import { useMemo } from "react";
import { elfSpots, islandPoint, islandShape } from "@/entities/christmas-map/island-shape";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { PixelIcon } from "@/shared/ui";
import styles from "./FlatIsland.module.css";
import { MiloFace } from "@/seasons/ui/MiloFace";

/** 섬을 비스듬히 본 것처럼 세로를 줄여요 */
const TILT = 0.6;
/** 섬 두께(아래로 보이는 흙 · 풀 띠) */
const DEPTH = 0.42;
const VIEW = { x: -2.6, y: -3.25, w: 6.2, h: 7.1 };
/** 요정을 눌렀을 때 확대 */
const FOCUS_SCALE = 2.6;

const px = (x: number) => ((x - VIEW.x) / VIEW.w) * 100;
const py = (z: number) => ((z * TILT - VIEW.y) / VIEW.h) * 100;

/** 지역마다 늘 같은 자리에 나무를 심어요(씨앗 고정) */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

type FlatPin = { departureSigunguCode: string; senderNickname: string };

/**
 * 2D 마일섬 (#124). 3D(WebGL)를 못 그리는 인앱 브라우저 · 기기에서 3D 섬 대신 보여요. 같은 모양 · 같은 테마예요.
 * - 다듬은 해안선을 비스듬히 본 눈섬 + 아래 풀 · 흙 띠(편지 쓰기 섬 색), 나무는 픽셀 나무
 * - 요정이 있는 지역은 노란빛으로 은은하게 녹아요
 * - 요정(픽셀 마일로)을 누르면 그 요정 쪽으로 확대해요(focusPin)
 */
export function FlatIsland({ ownerCode, pins, focusPin, onFocus, mineIndex }: {
  ownerCode: string;
  pins: FlatPin[];
  focusPin: number | null;
  onFocus: (pin: number | null) => void;
  mineIndex: number | null;
}) {
  const { rings, melts, trees, elves } = useMemo(() => {
    const { verts, rings: ringIndex, indices } = islandShape;
    const path = (dy: number, scale = 1) => ringIndex.map((ring) => {
      const pts = ring.map((i) => verts[i]);
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      return "M" + pts.map(([x, z]) => `${(cx + (x - cx) * scale).toFixed(3)},${((cz + (z - cz) * scale) * TILT + dy).toFixed(3)}`).join("L") + "Z";
    }).join("");
    const spots = elfSpots(pins.map((p) => p.departureSigunguCode));
    const codes = [...new Set(pins.map((p) => p.departureSigunguCode))];
    const melts = codes.map((code) => islandPoint(code)).filter((p) => p !== undefined);
    const rand = seeded(ownerCode);
    const trees: { x: number; z: number; s: number }[] = [];
    for (let tries = 0; tries < 500 && trees.length < 16; tries++) {
      const t = Math.floor(rand() * (indices.length / 3)) * 3;
      const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]].map((i) => verts[i]);
      const x = (a[0] + b[0] + c[0]) / 3, z = (a[1] + b[1] + c[1]) / 3;
      if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 0.45)) continue;
      if (trees.some((p) => Math.hypot(p.x - x, p.z - z) < 0.6)) continue;
      trees.push({ x, z, s: 0.8 + rand() * 0.4 });
    }
    trees.sort((a, b) => a.z - b.z);
    return {
      rings: { rock: path(DEPTH, 0.94), grass: path(0.1), snow: path(0) },
      melts, trees,
      elves: spots.map((p, i) => ({ ...p, i })).sort((a, b) => a.z - b.z),
    };
  }, [ownerCode, pins]);

  const focused = focusPin === null ? undefined : elves.find((e) => e.i === focusPin);
  const zoom = focused
    ? { transform: `scale(${FOCUS_SCALE})`, transformOrigin: `${px(focused.x)}% ${py(focused.z) - 4}%` }
    : undefined;

  return (
    <div className={styles.flat} onClick={(e) => { if (e.target === e.currentTarget) onFocus(null); }}>
      <div className={styles.board} style={zoom}>
        <svg className={styles.svg} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} aria-hidden>
          <defs>
            <radialGradient id="flat-melt">
              <stop offset="0" stopColor="var(--island-melt)" stopOpacity="0.85" />
              <stop offset="0.55" stopColor="var(--island-melt)" stopOpacity="0.45" />
              <stop offset="1" stopColor="var(--island-melt)" stopOpacity="0" />
            </radialGradient>
            <clipPath id="flat-top"><path d={rings.snow} /></clipPath>
          </defs>
          <path d={rings.rock} className={styles.rock} />
          <path d={rings.grass} className={styles.grass} />
          <path d={rings.snow} className={styles.snow} />
          <g clipPath="url(#flat-top)">
            {melts.map((m, i) => <ellipse key={i} cx={m.x} cy={m.z * TILT} rx={0.62} ry={0.62 * TILT} fill="url(#flat-melt)" />)}
          </g>
        </svg>
        {trees.map((t, i) => (
          <span key={i} className={styles.tree} style={{ left: `${px(t.x)}%`, top: `${py(t.z)}%`, ["--s" as string]: t.s }} aria-hidden>
            <PixelIcon name="tree" size={26} />
          </span>
        ))}
        {elves.map((e) => (
          <button
            key={e.i} type="button" className={styles.elf} data-focus={e.i === focusPin || undefined}
            style={{ left: `${px(e.x)}%`, top: `${py(e.z)}%` }}
            onClick={() => onFocus(e.i)}
            aria-label={`${regionLabel(pins[e.i].departureSigunguCode)} · ${pins[e.i].senderNickname}${e.i === mineIndex ? " (나)" : ""}`}
          >
            <MiloFace size={26} />
            {e.i === focusPin && <span className={styles.tag}>{pins[e.i].senderNickname}{e.i === mineIndex ? " · 나" : ""}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
