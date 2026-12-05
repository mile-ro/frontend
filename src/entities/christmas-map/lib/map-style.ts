import type { StyleSpecification } from "maplibre-gl";

/**
 * 크리스마스 밤 지도 스타일 (docs/DESIGN_SYSTEM.md §6). 타일은 OpenMapTiles 스키마.
 * 색은 hex 를 다시 쓰지 않고 화면의 CSS 토큰(--map-ground 등)을 읽어서 넣어요.
 * 글자 레이어가 없어서 글꼴(glyphs)을 안 받아요. 지역 이름은 MapCanvas 가 HTML 로 올려요.
 */
export type MapColors = { ground: string; block: string; road: string; water: string };

export function readMapColors(el: Element): MapColors {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return { ground: v("--map-ground"), block: v("--map-block"), road: v("--map-road"), water: v("--night-ground") };
}

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap</a>';

const ROADS = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"];
/** 줌별 길 굵기. 큰길(motorway~primary)은 더 굵게 */
const roadWidth = (big: number, mid: number, small: number) =>
  ["match", ["get", "class"], ["motorway", "trunk", "primary"], big, ["secondary", "tertiary"], mid, small];

export function mapStyle(tilesUrl: string, c: MapColors): StyleSpecification {
  return {
    version: 8,
    sources: { omt: { type: "vector", url: tilesUrl, attribution: ATTRIBUTION } },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": c.ground } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "block", type: "fill", source: "omt", "source-layer": "building", minzoom: 13, paint: { "fill-color": c.block } },
      {
        id: "road", type: "line", source: "omt", "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ROADS]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.road,
          "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 6, roadWidth(1, 0, 0), 10, roadWidth(2, 0.8, 0.3), 13, roadWidth(5, 3, 1.6), 16, roadWidth(18, 12, 7)],
        },
      },
    ],
  } as StyleSpecification;
}
