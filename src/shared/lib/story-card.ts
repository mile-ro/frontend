/**
 * 인스타 스토리 카드 이미지 (1080×1920 PNG). C03-s 스토리에 올리기(drawStoryCard), C06-s 스토리에 자랑하기(drawOpenStoryCard)가 써요.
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
 * C03-s 스토리 카드 (#128). 누구에게나 같은 부분(남색 밤하늘 · 눈 · 섬 · 「링크붙이기」 점선 칸)은
 * 미리 만든 바탕 그림 한 장이고, 여기서는 그 위에 「Merry Christmas」 글자 그림(자랑하기 카드와 같은 파일, #142)과
 * 「○○님이 마일섬에 초대했어요」 이름 줄만 그려요(3D 를 다시 그리지 않아요).
 * 이름 줄은 앱 지역 이름표와 같은 밤 유리 알약을 3배로 키운 모양이에요.
 * 점선 칸은 실제 링크 스티커보다 작게 그려 두어, 스티커를 올리면 칸이 다 가려져요
 */
export const STORY_BASE_SRC = "/seasons/christmas/story-base.webp"; // 밤하늘 · 섬 · 링크 칸 (글자 그림은 빼 두고 STORY_TITLE_SRC 로 따로 그려요)
/** 「Merry Christmas」 글자 그림. 편지 받기 · 자랑하기 카드가 함께 써요 */
export const STORY_TITLE_SRC = "/seasons/christmas/story-title.webp";
function drawTitle(ctx: CanvasRenderingContext2D, title: HTMLImageElement) {
  const tw = 880, th = (title.height / title.width) * tw;
  ctx.drawImage(title, (W - tw) / 2, 200, tw, th);
}
const NAME_Y = 790; // 이름 줄 가운데 (바탕의 글자와 섬 사이)
const NAME_MAX_W = 880; // 이름 알약 최대 폭(좌우 100 여백)

export async function drawStoryCard(card: StoryCard, themeEl: Element): Promise<Blob> {
  const css = getComputedStyle(themeEl);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const font = v("--font-ui") || "sans-serif";

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  const [base, title] = await Promise.all([loadImage(STORY_BASE_SRC), loadImage(STORY_TITLE_SRC), document.fonts?.ready]);
  ctx.drawImage(base, 0, 0, W, H);
  drawTitle(ctx, title); // 바탕에는 글자 그림이 없어요. 자랑하기 카드와 같은 그림을 같은 자리에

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

export type OpenCard = { count: number; name: string; island: string | null };

/** 테마 --sky-gradient(linear-gradient(180deg, #… 0, #… 20%, …)) 의 색 · 위치를 읽어 캔버스 세로 그라데이션으로 */
function skyStops(gradient: string): [string, number][] {
  return [...gradient.matchAll(/(#[0-9a-f]{3,8})\s+([\d.]+)%?/gi)].map((m) => [m[1], Math.min(1, Number(m[2]) / 100)]);
}

/** 같은 씨앗이면 늘 같은 자리 (눈 · 불꽃) */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** 이미지에서 투명한 가장자리를 잘라 내요 (3D 섬 캔버스는 위아래가 비어 있어요) */
function trimmed(img: HTMLImageElement) {
  const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return img;
  x.drawImage(img, 0, 0);
  const { data } = x.getImageData(0, 0, c.width, c.height);
  let l = c.width, r = -1, t = c.height, b = -1;
  for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) {
    if (data[(y * c.width + i) * 4 + 3] < 8) continue;
    if (i < l) l = i; if (i > r) r = i; if (y < t) t = y; if (y > b) b = y;
  }
  if (r < l) return null;
  const o = Object.assign(document.createElement("canvas"), { width: r - l + 1, height: b - t + 1 });
  o.getContext("2d")?.drawImage(c, l, t, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

/**
 * C06-s 스토리에 자랑하기 (#134). 편지 받기 카드(C03-s)와 같은 짜임이에요.
 * 위: 「Merry Christmas」 글자 그림 · 가운데: 지금 C05 화면의 3D 섬(요정 모두) ·
 * 아래: 「N명의 요정이 찾아왔어요」 · 「○○네 섬 구경하러가기」 · 「링크붙이기」 점선 칸.
 * 섬 그림이 없으면(WebGL 못 씀) 글자만 그려요
 */
export async function drawOpenStoryCard(card: OpenCard, themeEl: Element): Promise<Blob> {
  const css = getComputedStyle(themeEl);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const font = v("--font-ui") || "sans-serif";

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  const [title, island] = await Promise.all([
    loadImage(STORY_TITLE_SRC),
    card.island ? loadImage(card.island).catch(() => null) : null,
    document.fonts?.ready,
  ]);

  // 밤하늘: 앱과 같은 그라데이션
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  const stops = skyStops(v("--sky-gradient"));
  if (stops.length) stops.forEach(([c, at]) => sky.addColorStop(at, c));
  else sky.addColorStop(0, v("--night-ground"));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
    const g = ctx.createRadialGradient(x, y, 20, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  };
  glow(W / 2, 1060, 560, v("--lamp"), 0.22); // 섬 뒤 따뜻한 불빛

  // 눈
  const rnd = seeded(1225);
  ctx.fillStyle = v("--on-dark");
  for (let i = 0; i < 150; i++) {
    const near = rnd() < 0.18;
    ctx.globalAlpha = near ? 0.12 + rnd() * 0.18 : 0.2 + rnd() * 0.45;
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, near ? 4 + rnd() * 5 : 1.4 + rnd() * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 「Merry Christmas」 글자 그림
  drawTitle(ctx, title);

  // 섬: 투명한 가장자리를 잘라 가운데에
  const isl = island ? trimmed(island) : null;
  if (isl) {
    const maxW = 960, maxH = 720;
    const k = Math.min(maxW / isl.width, maxH / isl.height);
    const w = isl.width * k, h = isl.height * k;
    ctx.drawImage(isl, (W - w) / 2, 1080 - h / 2, w, h);
  }

  // 글자: 「N명」은 금색
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const head = `${card.count}명`, rest = "의 요정이 찾아왔어요";
  ctx.font = `600 64px ${font}`;
  const hw = ctx.measureText(head).width;
  ctx.font = `600 56px ${font}`;
  const rw = ctx.measureText(rest).width;
  const left = (W - hw - rw) / 2;
  ctx.textAlign = "left";
  ctx.font = `600 64px ${font}`;
  ctx.fillStyle = v("--gold");
  ctx.shadowColor = v("--gold-haze");
  ctx.shadowBlur = 24;
  ctx.fillText(head, left, 1500);
  ctx.shadowBlur = 0;
  ctx.font = `600 56px ${font}`;
  ctx.fillStyle = v("--on-dark");
  ctx.fillText(rest, left + hw, 1502);
  ctx.textAlign = "center";
  let size = 40;
  const visit = `${card.name}네 섬 구경하러가기`;
  ctx.font = `${size}px ${font}`;
  while (ctx.measureText(visit).width > 900 && size > 28) ctx.font = `${--size}px ${font}`;
  ctx.fillStyle = v("--on-dark-sub");
  ctx.fillText(visit, W / 2, 1582);

  // 「링크붙이기」 점선 칸 (편지 받기 카드와 같은 크기 · 모양)
  const sw = 340, sh = 96, sy = 1710;
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.roundRect((W - sw) / 2, sy - sh / 2, sw, sh, sh / 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.font = `40px ${font}`;
  ctx.fillText("링크붙이기", W / 2, sy + 2);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob 실패"))), "image/png"));
}

/** 이 브라우저가 이미지 파일 공유(저장 · 인스타로 보내기)를 지원하는지 */
export function canShareFile(file: File) {
  return typeof navigator !== "undefined" && Boolean(navigator.canShare?.({ files: [file] }));
}
