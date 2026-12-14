import { preparePhoto } from "./make-sticker";

/**
 * 「내 사진으로 만들기」 얼굴 (#110, 시험): 사진에서 얼굴을 동그랗게 잘라 3D 마일로 머리 앞면에 입혀요.
 * - 사진은 브라우저 안에서만 써요. preparePhoto 가 긴 변 1024 로 다시 그려서 EXIF(촬영 위치)도 남지 않아요
 * - 결과는 FACE_SIZE 정사각 캔버스 하나. 가장자리를 부드럽게 투명하게 해서 머리 살색과 자연스럽게 이어져요
 * - 같은 캔버스를 계속 다시 그려요. 3D 무대 텍스처 · 2D 그림이 이 캔버스를 그대로 읽어서, 끌어 옮기는 동안 바로 바뀌어요
 */
export const FACE_SIZE = 512;
/** 사진 위 동그라미: 가운데(cx, cy) · 반지름 r. 모두 사진 픽셀 */
export type FaceCrop = { cx: number; cy: number; r: number };
export type FacePhoto = { photo: HTMLCanvasElement; crop: FaceCrop; canvas: HTMLCanvasElement };

const FEATHER = 0.1; // 가장자리 부드럽게(반지름 비율)

export async function loadFacePhoto(file: File): Promise<FacePhoto> {
  const { photo } = await preparePhoto(file);
  const { width: w, height: h } = photo;
  // 처음 동그라미: 사진 위쪽 가운데(셀카 · 인물 사진은 얼굴이 대개 위쪽에 있어요)
  const r = Math.min(w, h) * 0.3;
  const crop = { cx: w / 2, cy: Math.min(h / 2, Math.max(r, h * 0.4)), r };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_SIZE;
  const face = { photo, crop, canvas };
  drawFace(face);
  return face;
}

/** 동그라미가 사진 밖으로 너무 나가지 않게 맞춰요 */
export function clampCrop(photo: HTMLCanvasElement, { cx, cy, r }: FaceCrop): FaceCrop {
  const short = Math.min(photo.width, photo.height);
  const rr = Math.min(Math.max(r, short * 0.06), short / 2);
  return {
    cx: Math.min(Math.max(cx, rr * 0.5), photo.width - rr * 0.5),
    cy: Math.min(Math.max(cy, rr * 0.5), photo.height - rr * 0.5),
    r: rr,
  };
}

/** crop 대로 face.canvas 를 다시 그려요 */
export function drawFace({ photo, crop, canvas }: FacePhoto) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { cx, cy, r } = crop;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, FACE_SIZE, FACE_SIZE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, cx - r, cy - r, r * 2, r * 2, 0, 0, FACE_SIZE, FACE_SIZE);
  // 동그랗게 자르고 가장자리를 흐리게
  const half = FACE_SIZE / 2;
  const fade = ctx.createRadialGradient(half, half, half * (1 - FEATHER), half, half, half);
  fade.addColorStop(0, "#000");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  ctx.globalCompositeOperation = "source-over";
}
