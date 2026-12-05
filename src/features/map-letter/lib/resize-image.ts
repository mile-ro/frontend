/**
 * 사진 줄이기 (브라우저에서). 올리기 전에 긴 변 1600px JPEG 으로 다시 그려요.
 * - 서버 한도 5MB 안으로 들어오게 화질을 0.85 → 0.7 → 0.5 순서로 낮춰 봐요
 * - 캔버스에 다시 그리면 사진 안의 촬영 위치(GPS) 같은 EXIF 정보가 빠져요. 정확한 위치는 저장하지 않는다는 원칙과 맞아요
 * - 투명한 PNG 는 흰 바탕에 그려요(편지지 위라 티가 안 나요)
 * - 휴대폰 사진의 회전 정보는 브라우저가 그릴 때 반영해요
 */
const MAX_EDGE = 1600;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const QUALITIES = [0.85, 0.7, 0.5];

/** 사진을 열지 못했어요 (사진이 아니거나, 이 브라우저가 못 여는 형식) */
export class ImageReadError extends Error {
  constructor() {
    super("사진을 열지 못했어요");
    this.name = "ImageReadError";
  }
}

export function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  return img
    .decode()
    .then(() => img)
    .catch(() => {
      throw new ImageReadError();
    })
    .finally(() => URL.revokeObjectURL(url));
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

export async function resizeImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new ImageReadError();
  const img = await loadImage(file);
  const ratio = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageReadError();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  for (const q of QUALITIES) {
    const blob = await toBlob(canvas, q);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new ImageReadError();
}
