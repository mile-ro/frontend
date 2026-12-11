import type { CSSProperties } from "react";
import type { PhotoLayout } from "../model";

/**
 * 편지 사진은 16:9 틀에 꽉 차게(cover) 넣고, 위치 · 확대를 { x, y, scale } 로 저장해요.
 * - x, y (0~1): 사진의 어느 쪽을 틀에 맞출지. 0 = 왼쪽(위) 끝, 0.5 = 가운데, 1 = 오른쪽(아래) 끝 (CSS object-position)
 * - scale (1~3): 꽉 찬 크기에서 얼마나 더 키울지. 그 점(x, y)을 기준으로 키워요
 * 어떤 값이어도 틀에 빈 곳이 생기지 않아요. 편지 쓰기(C02)와 편지 열기(C06)가 같은 모양으로 그려요.
 */
export const DEFAULT_PHOTO_LAYOUT: PhotoLayout = { x: 0.5, y: 0.5, scale: 1 };
export const PHOTO_SCALE_MIN = 1;
export const PHOTO_SCALE_MAX = 3;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number) => Math.round(v * 1000) / 1000; // 저장 값은 소수 셋째 자리까지

/** 서버 값이 범위를 벗어나도 틀이 비지 않게 맞춰요 */
export function normalizeLayout(l: PhotoLayout | null | undefined): PhotoLayout {
  if (!l) return DEFAULT_PHOTO_LAYOUT;
  return { x: clamp(l.x, 0, 1), y: clamp(l.y, 0, 1), scale: clamp(l.scale, PHOTO_SCALE_MIN, PHOTO_SCALE_MAX) };
}

/** <img> 에 그대로 넣는 스타일 (부모: 16:9, overflow hidden) */
export function photoStyle(layout: PhotoLayout | null | undefined): CSSProperties {
  const { x, y, scale } = normalizeLayout(layout);
  const at = `${x * 100}% ${y * 100}%`;
  return { width: "100%", height: "100%", objectFit: "cover", objectPosition: at, transform: `scale(${scale})`, transformOrigin: at };
}

type Size = { width: number; height: number };
type Point = { x: number; y: number }; // 틀 왼쪽 위 기준 px

/**
 * 끌기 · 확대를 한 번에 계산해요. 손가락(마우스) 아래 있던 사진의 점이 계속 손가락 아래에 오게 해요.
 * - 끌기: scale 은 그대로, from → to 로 손가락이 움직임
 * - 두 손가락 확대: 두 손가락 가운데가 from → to, 새 scale
 * - 휠 확대: from = to = 마우스 위치, 새 scale
 * 사진이 틀보다 남는 만큼만 움직여서 빈 곳이 생기지 않아요(그래서 끝에서는 손가락을 덜 따라와요).
 * frame: 틀 크기, natural: 사진 원래 크기
 */
export function moveLayout(start: PhotoLayout, scale: number, from: Point, to: Point, frame: Size, natural: Size): PhotoLayout {
  const s = clamp(scale, PHOTO_SCALE_MIN, PHOTO_SCALE_MAX);
  const cover = Math.max(frame.width / natural.width, frame.height / natural.height);
  // 한 축씩: p = 맞춤 점(0~1), F = 틀 길이, I = 꽉 찬 사진 길이. 화면 위치 = p·F + scale·I·(u − p) (u = 사진 안 위치 0~1)
  const axis = (p: number, F: number, I: number, a: number, b: number) => {
    const u = p + (a - p * F) / (start.scale * I); // 손가락 아래 있던 사진 위치
    const extra = s * I - F;
    return extra > 0.5 ? round(clamp((s * I * u - b) / extra, 0, 1)) : p;
  };
  return {
    x: axis(start.x, frame.width, natural.width * cover, from.x, to.x),
    y: axis(start.y, frame.height, natural.height * cover, from.y, to.y),
    scale: round(s),
  };
}
