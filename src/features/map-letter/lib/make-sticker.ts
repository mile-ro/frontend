import { cleanSpecks, guidedFilter } from "./refine-edge";
import { ImageReadError, loadImage, PHOTO_MAX_BYTES, releaseImage } from "./resize-image";
import { segmentSubject } from "./segment-subject";

/**
 * 내 사진 → 누끼 스티커 (A03-b). 결과는 지도 핀 · 편지에 그대로 쓰는 PNG 한 장이에요.
 * - 규격(디자인 시스템): 512×512 투명 PNG, 흰 테두리까지 안쪽 440 안에 들어가요. 모든 핀이 같은 크기로 보여요
 * - 흰 테두리는 그림에 구워요(서버는 조절 값을 따로 안 받아요). 떠 있는 그림자는 보여 줄 때 CSS(--shadow-sticker)로 줘요
 * - 배경이 이미 투명한 사진(아이폰에서 꾹 눌러 딴 스티커 등)은 지우기를 건너뛰고 테두리만 둘러요
 * - 원본 사진은 어디에도 올리지 않아요. 다시 그려서 EXIF(촬영 위치) 도 남지 않아요
 */
export const STICKER_SIZE = 512;
const CONTENT = 440; // 흰 테두리 포함
const BORDER = 6; // 512 기준 흰 테두리 두께. 다이컷 스티커처럼 얇게 (240 미리보기에서 약 3px)
const WORK_EDGE = 1024; // 계산용으로 줄이는 긴 변
const MIN_COVER = 0.02; // 주인공이 사진의 2% 보다 작으면 「물건을 찾지 못했어요」

/** 사진에서 주인공을 찾지 못했어요 (S03-f) */
export class NoSubjectError extends Error {
  constructor() {
    super("물건을 찾지 못했어요");
    this.name = "NoSubjectError";
  }
}

function canvas(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");
  if (!ctx) throw new ImageReadError();
  return [c, ctx] as const;
}

/** 이미 배경이 투명한 사진인지: 투명한 곳과 불투명한 곳이 둘 다 꽤 있어요 */
function hasTransparentBackground(pixels: Uint8ClampedArray) {
  let clear = 0;
  let solid = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 16) clear++;
    else if (pixels[i] > 240) solid++;
  }
  const total = pixels.length / 4;
  return clear / total > 0.05 && solid / total > MIN_COVER;
}

/**
 * 「주인공일 확률」→ 투명도. 애매한 곳(손끝 · 발 · 머리카락)이 잘리지 않으면서 바닥 · 매트는 빠지게 중간으로 잡아요:
 * 25% 아래는 지우고 45% 위는 다 남기고, 그 사이(가운데 35%)는 부드럽게
 */
const keep = (t: number) => {
  const x = Math.min(1, Math.max(0, (t - 0.25) / 0.2));
  return x * x * (3 - 2 * x);
};

type Box = { x: number; y: number; w: number; h: number };

/** 모델 결과(작은 해상도, 확률 그대로)를 투명도 캔버스로. 자르는 기준은 테두리를 다듬은 뒤에 적용해요 */
function probabilityCanvas({ data, width, height }: { data: Float32Array; width: number; height: number }) {
  const [small, sctx] = canvas(width, height);
  const img = new ImageData(width, height);
  for (let i = 0; i < data.length; i++) img.data[i * 4 + 3] = Math.round(data[i] * 255);
  sctx.putImageData(img, 0, 0);
  return small;
}

/** 두 번 봐요. ① 사진 전체로 주인공 자리를 찾고 ② 그 자리만 잘라 크게 다시 봐요 (모델이 작은 해상도로만 봐서, 가까이 볼수록 테두리가 정확해요) */
async function segmentTwice(photo: HTMLCanvasElement, mctx: CanvasRenderingContext2D) {
  const first = await segmentSubject(photo);
  if (!first.width || !first.height) throw new NoSubjectError();
  const [rough, rctx] = canvas(photo.width, photo.height);
  rctx.drawImage(probabilityCanvas(first), 0, 0, photo.width, photo.height);
  const found = measure(rough);
  if (found.cover < MIN_COVER) throw new NoSubjectError();

  const margin = Math.round(Math.max(found.w, found.h) * 0.12); // 처음에 덜 잡힌 곳까지 들어오게 여유를 둬요
  const area: Box = {
    x: Math.max(0, found.x - margin),
    y: Math.max(0, found.y - margin),
    w: 0,
    h: 0,
  };
  area.w = Math.min(photo.width, found.x + found.w + margin) - area.x;
  area.h = Math.min(photo.height, found.y + found.h + margin) - area.y;
  const [crop, cctx] = canvas(area.w, area.h);
  cctx.drawImage(photo, area.x, area.y, area.w, area.h, 0, 0, area.w, area.h);
  const second = await segmentSubject(crop);
  mctx.imageSmoothingQuality = "high";
  if (second.width && second.height) mctx.drawImage(probabilityCanvas(second), area.x, area.y, area.w, area.h);
  else mctx.drawImage(rough, 0, 0); // 두 번째가 비면 첫 번째 결과로
}

/**
 * 흐릿한 확률 테두리를 사진 색 경계에 붙이고(가이디드 필터) 자르는 기준(keep)을 적용한 뒤,
 * 떠 있는 작은 얼룩(사진의 0.2% 미만)은 지우고 안쪽 작은 구멍(0.05% 미만)은 메워요
 */
function refine(mctx: CanvasRenderingContext2D, pixels: Uint8ClampedArray, width: number, height: number) {
  const n = width * height;
  const shape = mctx.getImageData(0, 0, width, height);
  const prob = new Float32Array(n);
  for (let i = 0; i < n; i++) prob[i] = shape.data[i * 4 + 3] / 255;
  const radius = Math.max(2, Math.round(Math.max(width, height) * 0.008));
  const fitted = guidedFilter(pixels, prob, width, height, radius, 1e-4);
  const alpha = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) alpha[i] = Math.round(keep(fitted[i]) * 255);
  cleanSpecks(alpha, width, height, 0.002, 0.0005);
  for (let i = 0; i < n; i++) shape.data[i * 4 + 3] = alpha[i];
  mctx.putImageData(shape, 0, 0);
}

/** 주인공 모양(알파 0~255)을 사진 크기 캔버스로 만들어요 */
async function subjectMask(photo: HTMLCanvasElement, pixels: Uint8ClampedArray) {
  const [mask, mctx] = canvas(photo.width, photo.height);
  if (hasTransparentBackground(pixels)) {
    const own = new ImageData(photo.width, photo.height);
    for (let i = 3; i < pixels.length; i += 4) own.data[i] = pixels[i];
    mctx.putImageData(own, 0, 0);
    return mask;
  }
  await segmentTwice(photo, mctx);
  refine(mctx, pixels, photo.width, photo.height);
  return mask;
}

/** 주인공이 차지하는 칸(경계 상자)과 비율 */
function measure(mask: HTMLCanvasElement) {
  const { data } = mask.getContext("2d")!.getImageData(0, 0, mask.width, mask.height);
  let minX = mask.width, minY = mask.height, maxX = -1, maxY = -1, count = 0;
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      if (data[(y * mask.width + x) * 4 + 3] < 128) continue;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const cover = count / (mask.width * mask.height);
  return { cover, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export async function makeSticker(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new ImageReadError();
  const img = await loadImage(file, WORK_EDGE);
  const ratio = Math.min(1, WORK_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const [photo, pctx] = canvas(Math.max(1, Math.round(img.naturalWidth * ratio)), Math.max(1, Math.round(img.naturalHeight * ratio)));
  pctx.drawImage(img.source, 0, 0, photo.width, photo.height);
  releaseImage(img);
  const pixels = pctx.getImageData(0, 0, photo.width, photo.height).data;

  const mask = await subjectMask(photo, pixels);
  const box = measure(mask);
  if (box.cover < MIN_COVER || box.w < 8 || box.h < 8) throw new NoSubjectError();

  // 주인공만 남기기
  const [cut, cctx] = canvas(photo.width, photo.height);
  cctx.drawImage(photo, 0, 0);
  cctx.globalCompositeOperation = "destination-in";
  cctx.drawImage(mask, 0, 0);

  // 512 칸 가운데에, 테두리까지 440 안에 들어가게
  const scale = (CONTENT - BORDER * 2) / Math.max(box.w, box.h);
  const w = box.w * scale;
  const h = box.h * scale;
  const dx = (STICKER_SIZE - w) / 2;
  const dy = (STICKER_SIZE - h) / 2;
  const place = (ctx: CanvasRenderingContext2D, source: HTMLCanvasElement, ox = 0, oy = 0) =>
    ctx.drawImage(source, box.x, box.y, box.w, box.h, dx + ox, dy + oy, w, h);

  // 흰 테두리: 주인공 실루엣을 하얗게 칠해서 둘레로 조금씩 밀어 찍어요
  // 반쯤 투명한 가장자리까지 하얗게 하면 겹쳐 찍을 때 진해져서 테두리가 두꺼워져요. 눈에 보이는 부분(절반 이상 불투명)만 써요
  const [white, wctx] = canvas(STICKER_SIZE, STICKER_SIZE);
  wctx.imageSmoothingQuality = "high";
  place(wctx, cut);
  const shape = wctx.getImageData(0, 0, STICKER_SIZE, STICKER_SIZE);
  for (let i = 3; i < shape.data.length; i += 4) shape.data[i] = shape.data[i] >= 128 ? 255 : 0;
  wctx.putImageData(shape, 0, 0);
  wctx.globalCompositeOperation = "source-in";
  wctx.fillStyle = "#fff";
  wctx.fillRect(0, 0, STICKER_SIZE, STICKER_SIZE);

  const [out, octx] = canvas(STICKER_SIZE, STICKER_SIZE);
  octx.imageSmoothingQuality = "high";
  for (let r = BORDER / 2; r <= BORDER; r += BORDER / 2) {
    for (let a = 0; a < 32; a++) {
      const t = (a / 32) * Math.PI * 2;
      octx.drawImage(white, Math.cos(t) * r, Math.sin(t) * r);
    }
  }
  place(octx, cut);

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
  if (!blob || blob.size > PHOTO_MAX_BYTES) throw new ImageReadError();
  return blob;
}

/** 만들기가 너무 오래 걸려요 (저사양 · 느린 망). 계산은 멈출 수 없어서, 쓰는 쪽이 결과를 버려요 */
export class StickerTimeoutError extends Error {
  constructor() {
    super("스티커 만들기가 너무 오래 걸려요");
    this.name = "StickerTimeoutError";
  }
}

export function makeStickerWithin(file: File, ms: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new StickerTimeoutError()), ms);
    makeSticker(file).then(resolve, reject).finally(() => clearTimeout(t));
  });
}
