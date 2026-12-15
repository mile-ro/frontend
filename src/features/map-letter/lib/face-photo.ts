import { FACE_ASPECT } from "@/seasons/christmas/milo-3d";
import { preparePhoto } from "./make-sticker";

/**
 * 「내 사진으로 만들기」 얼굴 (#110, 시험): 사진에서 얼굴을 타원으로 잘라 3D 마일로 머리 앞면에 입혀요.
 * - 타원은 마일로 얼굴 자리(milo-3d FACE_W × FACE_H)와 같은 비율이라 머리에 붙여도 늘어나지 않아요. 탈 모자 구멍도 같은 크기예요
 * - 사진은 브라우저 안에서만 써요. preparePhoto 가 긴 변 1024 로 다시 그려서 EXIF(촬영 위치)도 남지 않아요
 * - 붙인 티가 안 나게: 가장자리를 넓게 흐리고, 볼 색을 뽑아(skin) 마일로 피부를 그 색으로 맞춰요. 흐려진 곳으로 같은 색 피부가 비쳐요
 * - 같은 캔버스를 계속 다시 그려요. 3D 무대 텍스처 · 2D 그림이 이 캔버스를 그대로 읽어서, 끌어 옮기는 동안 바로 바뀌어요
 */
export const FACE_SIZE = 512; // 캔버스 가로. 세로는 비율대로
/** 사진 위 타원: 가운데(cx, cy) · 세로 반지름 r (가로 반지름은 r × FACE_ASPECT). 모두 사진 픽셀 */
export type FaceCrop = { cx: number; cy: number; r: number };
export type FacePhoto = { photo: HTMLCanvasElement; crop: FaceCrop; canvas: HTMLCanvasElement; skin: number };
export { FACE_ASPECT };

const FEATHER = 0.28; // 가장자리를 흐리는 폭(반지름 비율)
const FALLBACK_SKIN = 0xf6c8aa;

export async function loadFacePhoto(file: File): Promise<FacePhoto> {
  const { photo } = await preparePhoto(file);
  const { width: w, height: h } = photo;
  // 처음 타원: 사진 위쪽 가운데(셀카 · 인물 사진은 얼굴이 대개 위쪽에 있어요)
  const r = Math.min(h, w / FACE_ASPECT) * 0.3;
  const crop = { cx: w / 2, cy: Math.min(h / 2, Math.max(r, h * 0.4)), r };
  const canvas = document.createElement("canvas");
  canvas.width = FACE_SIZE;
  canvas.height = Math.round(FACE_SIZE / FACE_ASPECT);
  const face = { photo, crop, canvas, skin: FALLBACK_SKIN };
  drawFace(face);
  return face;
}

/** 타원이 사진 밖으로 너무 나가지 않게 맞춰요 */
export function clampCrop(photo: HTMLCanvasElement, { cx, cy, r }: FaceCrop): FaceCrop {
  const most = Math.min(photo.height, photo.width / FACE_ASPECT) / 2;
  const rr = Math.min(Math.max(r, most * 0.12), most);
  return {
    cx: Math.min(Math.max(cx, rr * FACE_ASPECT * 0.5), photo.width - rr * FACE_ASPECT * 0.5),
    cy: Math.min(Math.max(cy, rr * 0.5), photo.height - rr * 0.5),
    r: rr,
  };
}

/** crop 대로 face.canvas 를 다시 그리고 face.skin 을 새로 뽑아요 */
export function drawFace(face: FacePhoto) {
  const { photo, crop, canvas } = face;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const { cx, cy, r } = crop, rx = r * FACE_ASPECT, W = canvas.width, H = canvas.height;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingQuality = "high";
  ctx.filter = "saturate(0.92) contrast(0.95)"; // 사진의 강한 대비를 조금 눌러 점토 질감과 어울리게 (filter 가 없는 브라우저는 그대로)
  ctx.drawImage(photo, cx - rx, cy - r, rx * 2, r * 2, 0, 0, W, H);
  ctx.filter = "none";
  face.skin = sampleSkin(ctx, W, H);

  // 타원으로 자르고 가장자리를 넓고 부드럽게 흐려요(부드러운 곡선으로 여러 단계)
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.translate(W / 2, H / 2);
  ctx.scale(1, H / W);
  const half = W / 2, fade = ctx.createRadialGradient(0, 0, 0, 0, 0, half);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, a = 1 - t * t * (3 - 2 * t); // smoothstep
    fade.addColorStop(1 - FEATHER + FEATHER * t, `rgba(0,0,0,${a.toFixed(3)})`);
  }
  fade.addColorStop(0, "#000");
  ctx.fillStyle = fade;
  ctx.fillRect(-half, -half, W, W);
  ctx.restore();
}

/** 양 볼(타원 가운데보다 조금 아래 양옆)의 색. 밝기 순으로 가운데 절반만 평균 내서 그림자 · 반사를 빼요 */
function sampleSkin(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const size = Math.round(W * 0.08), px: [number, number, number][] = [];
  for (const sx of [0.3, 0.7]) {
    const { data } = ctx.getImageData(Math.round(W * sx - size / 2), Math.round(H * 0.62 - size / 2), size, size);
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) px.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (px.length < 16) return FALLBACK_SKIN;
  px.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const mid = px.slice(Math.floor(px.length / 4), Math.ceil((px.length * 3) / 4));
  const avg = [0, 1, 2].map((c) => Math.round(mid.reduce((s, p) => s + p[c], 0) / mid.length));
  return (avg[0] << 16) | (avg[1] << 8) | avg[2];
}
