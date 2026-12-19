"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Button, ScreenLayout, ScreenTitle, TopBar } from "@/shared/ui";
import { clampCrop, FACE_ASPECT, type FaceCrop, type FacePhoto } from "../lib/face-photo";
import { STICKER_ACCEPT } from "./StickerStep";
import styles from "./FaceStep.module.css";

const BOX = 168; // 사진 칸 (CSS px)
const ROOM = 1.5; // 칸에는 타원 가로보다 1.5배 넓게 보여서 주변을 보며 맞춰요

/**
 * 「내 사진으로 만들기」 얼굴 맞추기 (#110, 시험). 뒤의 3D 무대가 마일로에게 다가가 있고, 사진을 옮기면 마일로 얼굴이 바로 바뀌어요.
 * 금색 타원은 마일로 얼굴 자리와 같은 비율(가로로 조금 긴 타원)이에요.
 * 사진 칸을 끌어 옮기고, 두 손가락이나 아래 막대로 크기를 바꿔요. 화면만 그려요(자르기 · 무대는 app 에서 조합)
 */
export function FaceStep({ face, version, onCrop, onRepick, onDone, onBack, saving, toast }: {
  face: FacePhoto;
  version: number; // face.canvas 를 다시 그릴 때마다 올라가요
  onCrop: (crop: FaceCrop) => void;
  onRepick: (file: File) => void;
  onDone: () => void;
  onBack: () => void; // 취소: 얼굴을 넣기 전으로
  saving: boolean;
  toast: ReactNode;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const { photo, crop } = face;
  const most = Math.min(photo.height, photo.width / FACE_ASPECT) / 2; // 가장 큰 세로 반지름

  // 칸 그리기: 타원 가로를 ROOM 배 넓게 (정사각)
  useEffect(() => {
    const ctx = view.current?.getContext("2d");
    if (!ctx) return;
    const side = crop.r * FACE_ASPECT * 2 * ROOM, size = ctx.canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(photo, crop.cx - side / 2, crop.cy - side / 2, side, side, 0, 0, size, size);
  }, [photo, crop, version]);

  // 끌기 · 두 손가락 확대
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const move = (e: React.PointerEvent) => {
    const pts = pointers.current;
    const before = pts.get(e.pointerId);
    if (!before) return;
    const pxPerPhoto = BOX / (crop.r * FACE_ASPECT * 2 * ROOM);
    if (pts.size === 1) {
      onCrop(clampCrop(photo, { ...crop, cx: crop.cx - (e.clientX - before.x) / pxPerPhoto, cy: crop.cy - (e.clientY - before.y) / pxPerPhoto }));
    } else {
      const [a, b] = [...pts.values()];
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [c, d] = [...pts.values()];
      const next = Math.hypot(c.x - d.x, c.y - d.y);
      if (gap > 0 && next > 0) onCrop(clampCrop(photo, { ...crop, r: crop.r * (gap / next) }));
      return;
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const release = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  // 막대: 왼쪽이 넓게(작은 얼굴) · 오른쪽이 좁게(큰 얼굴)
  const zoom = Math.round((1 - crop.r / most) * 100);

  return (
    <ScreenLayout
      theme="stage"
      top={<TopBar onBack={onBack} />}
      title={<ScreenTitle center sub="원본 사진은 저장하지 않아요">{"얼굴을 타원에\n맞춰 주세요"}</ScreenTitle>}
      cta={
        <>
          {toast}
          <div className={styles.editor}>
            <canvas
              ref={view}
              className={styles.view}
              width={BOX * 2}
              height={BOX * 2}
              role="img"
              aria-label="얼굴 사진. 끌어서 옮겨요"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
              onPointerMove={move}
              onPointerUp={release}
              onPointerCancel={release}
            />
            <span className={styles.ring} style={{ height: `${BOX / ROOM / FACE_ASPECT}px` }} aria-hidden />
          </div>
          <input
            className={styles.zoom}
            type="range"
            min={0}
            max={88}
            disabled={saving}
            value={zoom}
            aria-label="얼굴 크기"
            onChange={(e) => onCrop(clampCrop(photo, { ...crop, r: most * (1 - Number(e.target.value) / 100) }))}
          />
          <Button onClick={onDone} disabled={saving} aria-busy={saving || undefined}>이 얼굴로 할게요</Button>
          <label className={styles.repick}>
            <input
              type="file"
              disabled={saving}
              accept={STICKER_ACCEPT}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (file) onRepick(file);
              }}
            />
            다른 사진
          </label>
        </>
      }
    />
  );
}
