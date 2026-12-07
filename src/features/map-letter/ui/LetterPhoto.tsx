"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { moveLayout, photoStyle } from "@/entities/letter/lib/photo-layout";
import type { PhotoLayout } from "@/entities/letter/model";
import { Icon, RemoteImage } from "@/shared/ui";
import styles from "./LetterPhoto.module.css";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";
const WHEEL_SPEED = 0.0015; // 휠 한 칸(약 100) ≈ 16% 확대

type Point = { x: number; y: number };
type Gesture = { start: PhotoLayout; center: Point; dist: number };

/**
 * C02 편지지 안 사진 칸 (16:9, 선택). 화면만 그려요. 올리기 · 저장은 app/c/[mapId]/write 에서 조합해요.
 * - 비었을 때: 점선 칸을 누르면 사진을 골라요
 * - 붙였을 때: 한 손가락(마우스)으로 끌어서 옮기고, 두 손가락으로 벌리고 오므려서 확대해요. PC 는 휠로 확대해요
 *   확대는 두 손가락 가운데(PC 는 마우스 위치)를 중심으로 돼요
 *   오른쪽 위 X 로 빼요
 * Figma 에는 빈 칸만 있어서, 붙인 뒤 모양은 같은 틀 안에서 최소로 만들었어요
 */
export function LetterPhoto({ url, layout, onLayoutChange, onPick, onRemove, onExpired, uploading, removing }: {
  url: string | null;
  layout: PhotoLayout;
  onLayoutChange: (layout: PhotoLayout) => void;
  onPick: (file: File) => void;
  onRemove: () => void;
  onExpired?: () => void; // 서버 사진 주소(5분 유효)가 깨졌을 때 새 주소 받기
  uploading: boolean;
  removing: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const latest = useRef({ layout, onLayoutChange, natural });
  useEffect(() => {
    latest.current = { layout, onLayoutChange, natural };
  });

  // 휠 · 터치패드 벌리기(ctrl + 휠). 페이지가 같이 스크롤 · 확대되지 않게 passive 가 아닌 리스너로 막아요
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { layout: now, onLayoutChange: change, natural: size } = latest.current;
      if (!size) return;
      const box = el.getBoundingClientRect();
      const at = { x: e.clientX - box.left, y: e.clientY - box.top }; // 마우스 아래 점이 그대로 있게
      change(moveLayout(now, now.scale * Math.exp(-e.deltaY * WHEEL_SPEED), at, at, box, size));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [url]);

  const picker = (
    <input
      ref={input}
      type="file"
      accept={ACCEPT}
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // 같은 사진을 다시 골라도 바뀌게
        if (file) onPick(file);
      }}
    />
  );

  if (!url) {
    return (
      <>
        {picker}
        <button
          type="button"
          className={styles.slot}
          onClick={() => !uploading && input.current?.click()}
          aria-busy={uploading || undefined}
        >
          <Icon name="image" size={18} />
          {uploading ? "사진 올리는 중…" : "사진 붙이기 (선택)"}
        </button>
      </>
    );
  }

  /** 지금 손가락들의 가운데(틀 기준 px)와 두 손가락 사이 거리 */
  const measure = () => {
    const pts = [...pointers.current.values()];
    const box = frame.current?.getBoundingClientRect();
    if (pts.length === 0 || !box) return null;
    const center = {
      x: pts.reduce((sum, p) => sum + p.x, 0) / pts.length - box.left,
      y: pts.reduce((sum, p) => sum + p.y, 0) / pts.length - box.top,
    };
    const dist = pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    return { center, dist, box };
  };

  /** 손가락이 늘거나 줄 때마다 지금 위치에서 새로 시작해요 (두 손가락 → 한 손가락이 돼도 튀지 않게) */
  const restart = () => {
    const m = measure();
    gesture.current = m && { start: latest.current.layout, center: m.center, dist: m.dist };
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // 칸 밖으로 손가락이 나가도 계속 따라가요
    } catch {
      // 이미 떨어진 포인터면 그냥 둬요
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    restart();
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const m = measure();
    if (!g || !m || !natural) return;
    const scale = g.dist > 0 && m.dist > 0 ? (g.start.scale * m.dist) / g.dist : g.start.scale;
    onLayoutChange(moveLayout(g.start, scale, g.center, m.center, m.box, natural));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    restart();
  };

  return (
    <div className={styles.attached}>
      {picker}
      <div
        ref={frame}
        className={styles.frame}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-busy={removing || undefined}
      >
        {/* 브라우저 안 주소(blob:) · 짧게 유효한 S3 주소라 next/image 를 거치지 않아요 */}
        <RemoteImage
          src={url}
          alt="편지에 붙인 사진"
          draggable={false}
          style={photoStyle(layout)}
          onLoad={(e) => setNatural({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
          onExpired={onExpired}
        />
        <button type="button" className={styles.remove} onClick={() => !removing && onRemove()} aria-label="사진 빼기">
          <Icon name="close" size={16} />
        </button>
      </div>
      <p className={styles.hint}>끌어서 옮기고, 사진을 맞춰주세요.</p>
    </div>
  );
}
