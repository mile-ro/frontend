/**
 * 인스타 스토리 카드 이미지 (1080×1920 PNG). 마일맵 화면을 찍은 이미지를 가운데 두고 글자를 얹어요.
 * 인앱 브라우저는 파일 다운로드가 막혀서, 이 이미지를 <img>로 띄워 길게 눌러 저장하게 해요.
 */
export type StoryCard = { eyebrow: string; title: string; imageSrc: string };

const W = 1080;
const H = 1920;
// 마일맵 팔레트(지도 배경·불빛·눈·금색)와 맞춘 값. 디자인 토큰이 생기면 여기만 바꿔요.
const COLOR = { nightGround: "#16291f", mapGround: "#24402f", lamp: "#ffc75e", snow: "#fff4de", gold: "#e3c579", onDark: "#fff8e1" };
/** 카드 아래 주소 글자. 도메인이 정해지면 여기만 바꿔요 */
export const STORY_SITE_LABEL = "milero.kr";

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function drawStoryCard(card: StoryCard): Promise<Blob> {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  await document.fonts?.ready;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, COLOR.nightGround);
  bg.addColorStop(0.6, COLOR.mapGround);
  bg.addColorStop(1, COLOR.nightGround);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 눈 (매번 같은 자리)
  ctx.fillStyle = COLOR.snow;
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.2 + ((i * 37) % 50) / 100;
    ctx.beginPath();
    ctx.arc((i * 397) % W, (i * 653) % (H - 500), 2 + (i % 4) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 지도 이미지 + 불빛
  const img = await loadImage(card.imageSrc);
  const iw = 880;
  const ih = (img.height / img.width) * iw;
  const cx = W / 2;
  const cy = 760;
  const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 480);
  glow.addColorStop(0, COLOR.lamp);
  glow.addColorStop(1, "transparent");
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 480, cy - 480, 960, 960);
  ctx.globalAlpha = 1;
  ctx.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);

  // 글자 (왼쪽 아래)
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = COLOR.gold;
  ctx.font = "600 52px sans-serif";
  ctx.fillText(card.eyebrow, 96, 1420);
  ctx.fillStyle = COLOR.onDark;
  ctx.font = "600 92px sans-serif";
  card.title.split("\n").forEach((line, i) => ctx.fillText(line, 96, 1550 + i * 124));
  ctx.font = "400 40px sans-serif";
  ctx.fillStyle = COLOR.gold;
  ctx.fillText(STORY_SITE_LABEL, 96, 1840);

  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("toBlob 실패"))), "image/png"));
}
