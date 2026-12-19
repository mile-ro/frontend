export type FaceTexture = { canvas: HTMLCanvasElement; skin: number };
export const FALLBACK_SKIN = 0xf6c8aa;

export async function loadFaceTexture(url: string): Promise<FaceTexture> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("얼굴 사진을 그리지 못했어요");
  ctx.drawImage(img, 0, 0);
  return { canvas, skin: sampleSkin(ctx, canvas.width, canvas.height) };
}

/** 양 볼(타원 가운데보다 조금 아래 양옆)의 색. 밝기 순으로 가운데 절반만 평균 내서 그림자 · 반사를 빼요 */
export function sampleSkin(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const size = Math.max(1, Math.round(W * 0.08)), px: [number, number, number][] = [];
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
