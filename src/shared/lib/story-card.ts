/**
 * 인스타 스토리 카드 이미지 (1080×1920 PNG). C03-s 스토리에 올리기(drawStoryCard), C06-s 스토리에 자랑하기(drawArrivalCard)가 써요.
 * 색은 hex 를 다시 쓰지 않고 화면의 CSS 토큰을 읽어요(theme 요소를 넘겨 받아요).
 * 인앱 브라우저는 파일 다운로드가 막혀서, 이 이미지를 <img> 로 띄워 길게 눌러 저장하는 게 기본이에요 (ARCHITECTURE §3-2)
 */
/** name: 마일섬 주인 이름 */
export type StoryCard = { name: string };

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

/**
 * C03-s 스토리 카드 (#128). 누구에게나 같은 부분(남색 밤하늘 · 눈 · 「Merry Christmas」 글자 · 섬 · 「링크붙이기」 점선 칸)은
 * 미리 만든 바탕 그림 한 장이고, 여기서는 그 위에 「○○님이 마일섬에 초대했어요」 이름 줄만 그려요(3D 를 다시 그리지 않아요).
 * 이름 줄은 앱 지역 이름표와 같은 밤 유리 알약을 3배로 키운 모양이에요.
 * 점선 칸은 실제 링크 스티커보다 작게 그려 두어, 스티커를 올리면 칸이 다 가려져요
 */
export const STORY_BASE_SRC = "/seasons/christmas/story-base.webp";
const NAME_Y = 790; // 이름 줄 가운데 (바탕의 글자와 섬 사이)
const NAME_MAX_W = 880; // 이름 알약 최대 폭(좌우 100 여백)

export async function drawStoryCard(card: StoryCard, themeEl: Element): Promise<Blob> {
  const css = getComputedStyle(themeEl);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const font = v("--font-ui") || "sans-serif";

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  const [base] = await Promise.all([loadImage(STORY_BASE_SRC), document.fonts?.ready]);
  ctx.drawImage(base, 0, 0, W, H);

  // 이름이 길면 글자를 30px 까지 줄이고, 그래도 넘치면 이름 끝을 「…」로 잘라 알약이 NAME_MAX_W 안에 들어와요(이름은 최대 20자)
  const line = (name: string) => `${name}님이 마일섬에 초대했어요`;
  const fits = (s: string, px: number) => ctx.measureText(s).width + px * 1.5 <= NAME_MAX_W; // 글자 + 알약 좌우 여백
  let size = 48;
  let text = line(card.name);
  ctx.font = `${size}px ${font}`;
  while (!fits(text, size) && size > 30) ctx.font = `${--size}px ${font}`;
  const chars = [...card.name];
  while (!fits(text, size) && chars.length > 1) {
    chars.pop();
    text = line(`${chars.join("").trimEnd()}…`);
  }
  const h = size * 2.1, w = ctx.measureText(text).width + size * 1.5;
  ctx.fillStyle = v("--night-glass");
  ctx.strokeStyle = v("--night-line");
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect((W - w) / 2, NAME_Y - h / 2, w, h, 42);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = v("--on-dark");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, W / 2, NAME_Y + 2);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob 실패"))), "image/png"));
}

/** 카드 아래 주소 글자. 도메인이 정해지면 여기만 바꿔요 */
export const STORY_SITE_LABEL = "milero.kr";

export type ArrivalCard = { count: number; name: string; imageSrc: string };

/**
 * C06-s 「편지 N통 · ○○의 마일섬에 도착했어요」 카드 (Figma v3.3 3293:51389).
 * Figma 카드 216×384 를 그대로 5배(1080×1920)로 그려요. 편지 내용은 넣지 않아요
 */
export async function drawArrivalCard(card: ArrivalCard, themeEl: Element): Promise<Blob> {
  const css = getComputedStyle(themeEl);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const font = v("--font-ui") || "sans-serif";
  const X = 5; // Figma px → 카드 px

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  await document.fonts?.ready;

  ctx.fillStyle = v("--night-ground");
  ctx.fillRect(0, 0, W, H);

  // 선물 자리 (Figma 160 원, 위 72). 픽셀 빨간 봉투(#124) + 금빛으로 채워요
  const img = await loadImage(card.imageSrc);
  const cx = W / 2;
  const cy = (72 + 80) * X;
  const r = 80 * X;
  const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, r);
  glow.addColorStop(0, v("--lamp"));
  glow.addColorStop(1, "transparent");
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  const iw = 120 * X;
  const ih = (img.height / img.width) * iw;
  ctx.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);

  // 글자: Figma 글자 상자 위(top) · 크기 · 줄 높이를 5배로. 줄 높이 가운데에 놓아요
  const text = (s: string, top: number, size: number, lineHeight: number, weight: number, color: string, spacing = 0) => {
    ctx.font = `${weight} ${size * X}px ${font}`;
    ctx.fillStyle = color;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing * X}px`;
    ctx.textBaseline = "middle";
    ctx.fillText(s, 20 * X, (top + lineHeight / 2) * X);
  };
  text("Merry Christmas", 26, 13, 18, 500, v("--lamp"), -0.2);
  text(`편지 ${card.count}통`, 262, 26, 35, 600, v("--on-dark"), -0.52);
  text(`${card.name}의 마일섬에 도착했어요`, 300, 14, 21, 400, v("--on-dark-sub"), -0.042);
  text(STORY_SITE_LABEL, 350, 12, 17, 400, v("--on-dark-faint"));

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob 실패"))), "image/png"));
}

/** 이 브라우저가 이미지 파일 공유(저장 · 인스타로 보내기)를 지원하는지 */
export function canShareFile(file: File) {
  return typeof navigator !== "undefined" && Boolean(navigator.canShare?.({ files: [file] }));
}
