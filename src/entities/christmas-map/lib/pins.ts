import { findSigungu } from "@/entities/sigungu/lib/regions";
import type { MapPin } from "../model";

type LngLat = [number, number];
export type PinFeature = { type: "Feature"; geometry: { type: "Point"; coordinates: LngLat }; properties: { idx: number } };

// MapLibre 는 줌 0 에서 세계가 512px 라서, 위도 37.5° 에서 1km ≈ 줌 12 66px · 줌 13 132px.
// 이웃 핀이 줌 12 에서 약 56px(묶음 범위 110px 안, 묶여 있음) · 가장 크게(줌 13) 약 112px 떨어져서 마커(72×105, 이름표 포함)가 안 겹쳐요
const SPREAD_KM = 0.85;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // 약 137.5°. 해바라기 씨처럼 고르게 퍼져요
const KM_PER_DEG = 111.32; // 위도 1도 ≈ 111km

/** 시군구 코드 → [경도, 위도]. 모르는 코드면 null */
export function lngLatOf(code: string | null): LngLat | null {
  const s = code ? findSigungu(code) : undefined;
  return s ? [s.longitude, s.latitude] : null;
}

/** 같은 자리 k번째 핀: 0번은 가운데, 그 뒤는 가운데 둘레에 나선 모양으로 조금씩 바깥에 */
export function spreadAround([lng, lat]: LngLat, k: number): LngLat {
  if (k === 0) return [lng, lat];
  const km = SPREAD_KM * Math.sqrt(k);
  const angle = k * GOLDEN_ANGLE;
  const dLat = (km * Math.sin(angle)) / KM_PER_DEG;
  const dLng = (km * Math.cos(angle)) / (KM_PER_DEG * Math.cos((lat * Math.PI) / 180));
  return [lng + dLng, lat + dLat];
}

/**
 * 편지 핀 → GeoJSON. 위치는 출발 시군구 가운데(구 단위까지만). 출발 위치가 없으면 마일섬 위치에 둬요.
 * 같은 자리 편지는 한 점에 겹쳐서, 보낸 시각 순으로 번호를 붙여 가운데 둘레에 흩어 둬요(spreadAround).
 * 화면에서만 나누는 자리라 실제 위치가 아니에요. 순서로 정해서 새로고침해도 같고, 새 편지는 뒤에 붙어 원래 핀은 안 움직여요.
 * idx 는 pins 배열 순서(클러스터 대표 편지를 고를 때 씀)
 */
export function pinFeatures(pins: MapPin[], home: LngLat): { type: "FeatureCollection"; features: PinFeature[] } {
  // 가운데 좌표로 묶어요. 출발 위치 없는 편지(마일섬 위치)와 주인 동네 편지도 같은 자리라 한 줄로 세워서 안 겹쳐요
  const groups = new Map<string, { center: LngLat; idxs: number[] }>();
  pins.forEach((p, idx) => {
    const center = lngLatOf(p.departureSigunguCode) ?? home;
    const key = center.join(",");
    const group = groups.get(key);
    if (group) group.idxs.push(idx);
    else groups.set(key, { center, idxs: [idx] });
  });
  const coords = new Array<LngLat>(pins.length);
  for (const { center, idxs } of groups.values()) {
    const order = [...idxs].sort((a, b) => sentAt(pins[a]) - sentAt(pins[b]) || a - b);
    order.forEach((idx, k) => { coords[idx] = spreadAround(center, k); });
  }
  return {
    type: "FeatureCollection",
    features: pins.map((_, idx) => ({ type: "Feature", geometry: { type: "Point", coordinates: coords[idx] }, properties: { idx } })),
  };
}

/** 보낸 시각(ms). 없으면 맨 뒤 */
const sentAt = (p: MapPin) => (p.departedAt ? Date.parse(p.departedAt) : Number.POSITIVE_INFINITY);
