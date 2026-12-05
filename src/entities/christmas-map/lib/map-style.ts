import type { StyleSpecification } from "maplibre-gl";

/**
 * 크리스마스 밤 지도 스타일 (docs/DESIGN_SYSTEM.md §6). 타일은 OpenMapTiles 스키마.
 * 색은 hex 를 다시 쓰지 않고 화면의 CSS 토큰(--map-block 등)을 읽어서 넣어요.
 * - 길 · 건물은 그리지 않아요. 땅을 블록 색으로 칠하고, 시 · 도 · 시 · 군 · 구 경계를 흰 눈(--snow) 선으로 그어서
 *   지역이 블록처럼 나뉘어 보이게 해요
 * - 글자 레이어가 없어서 글꼴(glyphs)을 안 받아요. 지역 이름은 MapCanvas 가 HTML 로 올려요
 */
export type MapColors = { land: string; gap: string; water: string };

export function readMapColors(el: Element): MapColors {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return { land: v("--map-block"), gap: v("--snow"), water: v("--night-ground") };
}

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap</a>';

/** 블록 사이 경계선 굵기: 줌이 커질수록 넓게. 시 · 도(4)는 시 · 군 · 구(6 · 7)보다 넓게 */
const gapWidth = (wide: number, narrow: number) => ["match", ["get", "admin_level"], 4, wide, narrow];

export function mapStyle(tilesUrl: string, c: MapColors): StyleSpecification {
  return {
    version: 8,
    sources: { omt: { type: "vector", url: tilesUrl, attribution: ATTRIBUTION } },
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.land } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": c.water } },
      {
        id: "gap", type: "line", source: "omt", "source-layer": "boundary",
        filter: ["all", ["in", ["get", "admin_level"], ["literal", [4, 6, 7]]], ["!=", ["get", "maritime"], 1]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": c.gap,
          "line-width": ["interpolate", ["linear"], ["zoom"], 6, gapWidth(1.5, 0.6), 9, gapWidth(3, 1.5), 13, gapWidth(6, 4)],
        },
      },
    ],
  } as StyleSpecification;
}
