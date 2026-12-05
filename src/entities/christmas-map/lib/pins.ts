import { findSigungu } from "@/entities/sigungu/lib/regions";
import type { MapPin } from "../model";

type LngLat = [number, number];
export type PinFeature = { type: "Feature"; geometry: { type: "Point"; coordinates: LngLat }; properties: { idx: number } };

/** 시군구 코드 → [경도, 위도]. 모르는 코드면 null */
export function lngLatOf(code: string | null): LngLat | null {
  const s = code ? findSigungu(code) : undefined;
  return s ? [s.longitude, s.latitude] : null;
}

/**
 * 편지 핀 → GeoJSON. 위치는 출발 시군구 가운데(구 단위까지만).
 * 출발 위치가 없으면 마일맵 위치에 둬요. idx 는 pins 배열 순서(클러스터 대표 편지를 고를 때 씀)
 */
export function pinFeatures(pins: MapPin[], home: LngLat): { type: "FeatureCollection"; features: PinFeature[] } {
  return {
    type: "FeatureCollection",
    features: pins.map((p, idx) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: lngLatOf(p.departureSigunguCode) ?? home },
      properties: { idx },
    })),
  };
}
