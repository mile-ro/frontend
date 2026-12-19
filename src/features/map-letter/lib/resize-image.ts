export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** 사진을 열지 못했어요 (사진이 아니거나, 이 브라우저가 못 여는 형식) */
export class ImageReadError extends Error {
  constructor() {
    super("사진을 열지 못했어요");
    this.name = "ImageReadError";
  }
}

/** 그릴 수 있는 사진. naturalWidth · naturalHeight 는 줄이기 전이 아니라 source 의 크기예요 */
export type DecodedImage = { source: CanvasImageSource; naturalWidth: number; naturalHeight: number };

/**
 * 사진 열기. maxEdge 보다 큰 사진은 디코드 단계에서 줄여서 열어요(저사양 · 인앱에서 수천만 화소를 통째로 풀지 않게).
 * 크기는 onload 로 먼저 알아내고, 줄이기는 createImageBitmap 이 있을 때만 해요(없으면 예전처럼 통째로 열어요)
 */
export async function loadImage(file: Blob, maxEdge?: number): Promise<DecodedImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new ImageReadError());
    });
    const { naturalWidth: w, naturalHeight: h } = img;
    const ratio = maxEdge ? maxEdge / Math.max(w, h) : 1;
    if (ratio < 1 && typeof createImageBitmap === "function") {
      try {
        const rw = Math.max(1, Math.round(w * ratio));
        const rh = Math.max(1, Math.round(h * ratio));
        const bitmap = await createImageBitmap(file, { resizeWidth: rw, resizeHeight: rh, resizeQuality: "medium", imageOrientation: "from-image" });
        return { source: bitmap, naturalWidth: bitmap.width, naturalHeight: bitmap.height };
      } catch {
        // 못 줄이면 아래에서 통째로 열어요
      }
    }
    await img.decode().catch(() => {
      throw new ImageReadError();
    });
    return { source: img, naturalWidth: w, naturalHeight: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 다 그린 뒤 비트맵 메모리를 바로 놓아줘요(img 요소는 가비지 컬렉션에 맡겨요) */
export const releaseImage = (img: DecodedImage) => {
  if (typeof ImageBitmap !== "undefined" && img.source instanceof ImageBitmap) img.source.close();
};

const LETTER_PHOTO_MAX_EDGE = 800;
const QUALITIES = [0.85, 0.7, 0.5];

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/** 본문 사진을 긴 변 800px 이하의 JPEG로 그려 촬영 위치 등의 EXIF를 제거해요. */
export async function resizeImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new ImageReadError();
  const img = await loadImage(file, LETTER_PHOTO_MAX_EDGE);
  const ratio = Math.min(1, LETTER_PHOTO_MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageReadError();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img.source, 0, 0, canvas.width, canvas.height);
  releaseImage(img);

  for (const q of QUALITIES) {
    const blob = await toBlob(canvas, q);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new ImageReadError();
}
