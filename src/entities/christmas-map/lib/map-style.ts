import type { StyleSpecification } from "maplibre-gl";

/**
 * 크리스마스 밤 지도 스타일 (docs/DESIGN_SYSTEM.md §6). 타일은 OpenMapTiles 스키마.
 * 색은 hex 를 다시 쓰지 않고 화면의 CSS 토큰(--map-ground 등)을 읽어서 넣어요.
 * - 동네 골목은 그리지 않아요. 큰길만 흐린 눈길처럼, 시 · 구 경계를 나눠 보여요
 * - 글자 레이어가 없어서 글꼴(glyphs)을 안 받아요. 지역 이름은 MapCanvas 가 HTML 로 올려요
 */
export type MapColors = { ground: string; block: string; water: string; snowRoad: string; boundary: string };

export function readMapColors(el: Element): MapColors {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    ground: v("--map-ground"), block: v("--map-block"), water: v("--night-ground"),
    snowRoad: v("--map-snow-road"), boundary: v("--map-boundary"),
  };
}

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap</a>';

/** 큰길만 (고속도로 · 간선 · 주요 도로). 동네 길은 빼요 */
const BIG_ROADS = ["motorway", "trunk", "primary"];

export function mapStyle(tilesUrl: string, c: MapColors): StyleSpecification {
  return {
    version: 8,
    sources: { omt: { type: "vector", url: tilesUrl, attribution: ATTRIBUTION } },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": c.ground } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "block", type: "fill", source: "omt", "source-layer": "building", minzoom: 14, paint: { "fill-color": c.block } },
      {
        id: "snow-road", type: "line", source: "omt", "source-layer": "transportation",
        filter: ["all", ["in", ["get", "class"], ["literal", BIG_ROADS]], ["!=", ["get", "brunnel"], "tunnel"]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.snowRoad,
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 7, 0.6, 11, 2, 14, 6, 16, 12],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 7, 0.4, 14, 3], // 눈 쌓인 길처럼 가장자리를 흐리게
        },
      },
      {
        // 시 · 도(4)는 조금 굵게, 시 · 군 · 구(6)와 일반구(7)는 가늘게. 모두 점선, 바다 경계는 빼요
        id: "boundary", type: "line", source: "omt", "source-layer": "boundary",
        filter: ["all", ["in", ["get", "admin_level"], ["literal", [4, 6, 7]]], ["!=", ["get", "maritime"], 1]],
        layout: { "line-join": "round" },
        paint: {
          "line-color": c.boundary,
          "line-width": ["match", ["get", "admin_level"], 4, 1.4, 1],
          "line-dasharray": ["literal", [3, 2]],
        },
      },
    ],
  } as StyleSpecification;
}
