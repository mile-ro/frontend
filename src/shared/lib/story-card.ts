/**
 * 인스타 스토리 카드 이미지 (1080×1920 PNG). C03-s 스토리에 올리기, C05 편지 도착 카드가 같이 써요.
 * 색은 hex 를 다시 쓰지 않고 화면의 CSS 토큰을 읽어요(theme 요소를 넘겨 받아요).
 * 인앱 브라우저는 파일 다운로드가 막혀서, 이 이미지를 <img> 로 띄워 길게 눌러 저장하는 게 기본이에요 (ARCHITECTURE §3-2)
 */
export type StoryCard = { eyebrow: string; title: string; imageSrc: string };

const W = 1080;
const H = 1920;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function drawStoryCard(card: StoryCard, themeEl: Element): Promise<Blob> {
  const css = getComputedStyle(themeEl);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const font = v("--font-ui") || "sans-serif";

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  await document.fonts?.ready;

  // 밤 지도 바탕 (위 → 아래)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, v("--night-ground"));
  bg.addColorStop(0.6, v("--map-ground"));
  bg.addColorStop(1, v("--night-ground"));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 눈 (매번 같은 자리)
  ctx.fillStyle = v("--snow");
  for (let i = 0; i < 70; i++) {
    const x = (i * 397) % W;
    const y = (i * 653) % (H - 500);
    ctx.globalAlpha = 0.2 + ((i * 37) % 50) / 100;
    ctx.beginPath();
    ctx.arc(x, y, 2 + (i % 4) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 편지 오브제 + 금빛
  const img = await loadImage(card.imageSrc);
  const iw = 560;
  const ih = (img.height / img.width) * iw;
  const cx = W / 2;
  const cy = 760;
  const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 420);
  glow.addColorStop(0, v("--lamp"));
  glow.addColorStop(1, "transparent");
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 420, cy - 420, 840, 840);
  ctx.globalAlpha = 1;
  ctx.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);

  // 글자 (왼쪽 아래)
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = v("--gold");
  ctx.font = `600 52px ${font}`;
  ctx.fillText(card.eyebrow, 96, 1420);
  ctx.fillStyle = v("--on-dark");
  ctx.font = `600 92px ${font}`;
  card.title.split("\n").forEach((line, i) => ctx.fillText(line, 96, 1550 + i * 124));

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob 실패"))), "image/png"));
}

/** 이 브라우저가 이미지 파일 공유(저장 · 인스타로 보내기)를 지원하는지 */
export function canShareFile(file: File) {
  return typeof navigator !== "undefined" && Boolean(navigator.canShare?.({ files: [file] }));
}
