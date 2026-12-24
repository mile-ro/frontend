/** 편지 사진을 읽어서 우리 페이지 안의 그림으로. 편지 그림 · 저장 파일에 넣으려면 주소(5분 유효)가 아니라 그림 자체가 있어야 해요 */
export async function loadPhoto(url: string): Promise<HTMLImageElement> {
  // 화면에 먼저 뜬 사진이 브라우저 캐시에 있으면 읽기 허용 표시가 빠져 막힐 수 있어서, 캐시를 쓰지 않아요
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`사진 응답 ${res.status}`);
  const blobUrl = URL.createObjectURL(await res.blob());
  try {
    const img = new Image();
    img.src = blobUrl;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

const MAX_SIDE = 1280;

/** 파일에 넣을 사진. 긴 쪽 1280px 까지 줄인 jpg 주소(data:) */
export function photoDataUrl(img: HTMLImageElement): string {
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  ctx.fillStyle = "white"; // jpg 는 투명한 곳이 까맣게 나와요
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}
