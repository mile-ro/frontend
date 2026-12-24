import { normalizeLayout } from "@/entities/letter/lib/photo-layout";
import type { PhotoLayout } from "@/entities/letter/model";
import { type KeptLetter, PAPER_TOKENS } from "./kept-letter";

/**
 * 편지 한 통을 그림 한 장(png)으로 (편지 모아 보기 「이 편지 사진으로 저장」).
 * - 폭 1080. 짧은 편지는 글씨를 크게, 길면 줄이고, 그래도 넘치면 그림을 아래로 늘려요(글씨가 폰에서 못 읽게 작아지지 않게)
 * - 글씨는 갈무리(11픽셀 글꼴)라 11의 배수로만 키워야 픽셀이 고르게 나와요
 * - 배경: 밤하늘 · 별 · 눈은 여기서 그리고, 아래 눈 마을은 미리 그려 둔 3D 그림이에요. 그림이 길어지면 하늘만 늘어나요
 * - 색은 화면의 CSS 토큰을 읽어요 (themeEl)
 */
const W = 1080, MIN_H = 1920;
const SIDE = 60, FRAME = 36, PAD = 52; // 화면 옆 여백 · 편지지 테두리 · 종이 안쪽 여백
const SHEET_X = SIDE + FRAME, SHEET_W = W - SHEET_X * 2, TEXT_X = SHEET_X + PAD, TEXT_W = SHEET_W - PAD * 2;
const ELF = 400, SIGN = 120; // 요정 크기 · 편지지 아래 milero 자리
const VILLAGE = { src: "/seasons/christmas/letter-village.webp", w: 1080, h: 860 }; // 맨 아래 눈 마을(위쪽은 투명하게 스며들어요)
/** 배경 후보. lights: 눈 마을 + 전구 줄, village: 눈 마을, stars: 밤하늘과 별. head 는 요정 위 여백, show 는 milero 글자 아래로 꼭 보이는 마을 높이 */
const BACKDROPS = { lights: { head: 120, show: 560 }, village: { head: 120, show: 560 }, stars: { head: 60, show: 0 } };
const BACKDROP = "village" as keyof typeof BACKDROPS;
const { head: HEAD, show: SHOW } = BACKDROPS[BACKDROP];
const SIZES = [55, 44, 33];
const MAX_SIDE = 16000, MAX_AREA = 16_000_000; // 아이폰 캔버스 한도(한 변 16384 · 1677만 픽셀)

/** 이모지처럼 여러 코드가 모인 글자를 쪼개지 않아요. 옛 브라우저는 코드 단위로 */
function glyphs(s: string): string[] {
  if (typeof Intl.Segmenter !== "function") return [...s];
  return Array.from(new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(s), (g) => g.segment);
}

/** 줄 나누기: 쓴 줄바꿈 그대로, 넘치면 띄어쓰기에서, 한 낱말이 한 줄보다 길면 글자에서 */
export function wrapLines(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split("\n")) {
    let line = "";
    for (const word of para.split(/(?<= )/)) {
      if (measure((line + word).trimEnd()) <= width) { line += word; continue; }
      if (line) out.push(line.trimEnd());
      line = "";
      if (measure(word.trimEnd()) <= width) { line = word; continue; }
      for (const g of glyphs(word)) {
        if (line && measure(line + g) > width) { out.push(line); line = ""; }
        line += g;
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

export async function drawLetterImage({ letter, elf, photo, layout, themeEl }: {
  letter: KeptLetter;
  elf: string; // 요정 그림 주소
  photo: HTMLImageElement | null;
  layout: PhotoLayout | null | undefined;
  themeEl: Element;
}): Promise<Blob> {
  const css = getComputedStyle(themeEl);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const font = v("--font-ui") || "sans-serif";
  const elfImg = Object.assign(new Image(), { src: elf }), village = Object.assign(new Image(), { src: VILLAGE.src });
  await Promise.all([
    elfImg.decode().catch(() => undefined),
    BACKDROP !== "stars" && village.decode().catch(() => undefined), // 못 받으면 하늘만 그려요
    ...SIZES.map((s) => document.fonts?.load(`${s}px ${font}`, letter.content + letter.from).catch(() => undefined)),
  ]);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d 없음");
  const gap = letter.paper === "MILO_REINDEER" ? 40 : -28; // 요정은 편지지 위에 걸터앉고, 루돌프 편지지만 빨간 코가 있어서 조금 띄워요
  const photoH = photo ? Math.round((TEXT_W * 9) / 16) : 0;
  const plan = (size: number) => {
    ctx.font = `${size}px ${font}`;
    const measure = (s: string) => ctx.measureText(s).width;
    const line = Math.round(size * 1.7);
    const to = wrapLines(`To. ${letter.to}`, TEXT_W - 250, measure); // 오른쪽 위 소인 자리를 비워요
    const body = wrapLines(letter.content, TEXT_W, measure);
    const from = wrapLines(`From. ${letter.from}`, TEXT_W, measure);
    const bodyLines = Math.max(body.length, 3);
    const sheetH = PAD + Math.max(to.length * line, 96) + 20 + bodyLines * line + (photo ? 32 + photoH : 0) + 28 + from.length * line + (letter.date ? 50 : 0) + PAD;
    return { size, line, to, body, bodyLines, from, sheetH, total: HEAD + ELF + gap + FRAME * 2 + sheetH + SIGN + SHOW };
  };
  let p = plan(SIZES[0]);
  for (const s of SIZES.slice(1)) if (p.total > MIN_H) p = plan(s);

  const H = Math.max(MIN_H, p.total);
  const k = Math.min(1, MAX_SIDE / H, Math.sqrt(MAX_AREA / (W * H))); // 줄바꿈만 수백 개여도 그림이 만들어지게
  canvas.width = Math.floor(W * k);
  canvas.height = Math.floor(H * k);
  ctx.scale(k, k);

  drawNight(ctx, v, H, village);

  const top = Math.round((H - p.total) / 2) + HEAD;
  if (elfImg.naturalWidth && BACKDROP !== "stars") {
    const glow = ctx.createRadialGradient(W / 2, top + ELF / 2, 40, W / 2, top + ELF / 2, 430); // 요정 뒤 따뜻한 빛
    glow.addColorStop(0, "rgba(255, 190, 90, 0.42)");
    glow.addColorStop(0.5, "rgba(255, 190, 90, 0.14)"); // 가장자리가 동그랗게 끊겨 보이지 않게 천천히 옅어져요
    glow.addColorStop(0.8, "rgba(255, 190, 90, 0.03)");
    glow.addColorStop(1, "rgba(255, 190, 90, 0)");
    ctx.globalCompositeOperation = "screen"; // 밤하늘이 탁해지지 않고 밝아지기만 하게
    ctx.fillStyle = glow;
    ctx.fillRect(0, top - 230, W, 860);
    ctx.globalCompositeOperation = "source-over";
  }
  if (elfImg.naturalWidth) ctx.drawImage(elfImg, (W - ELF) / 2, top, ELF, ELF);
  const frameY = top + ELF + gap, frameH = p.sheetH + FRAME * 2, sheetY = frameY + FRAME;
  const t = PAPER_TOKENS[letter.paper];
  drawPaper(ctx, letter.paper, v, frameY, frameH);

  // 종이 + 바느질 선
  const box = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  ctx.fillStyle = v(t.sheet);
  box(SHEET_X, sheetY, SHEET_W, p.sheetH, 40);
  ctx.fill();
  ctx.strokeStyle = v(t.stitch);
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 9]);
  box(SHEET_X + 16, sheetY + 16, SHEET_W - 32, p.sheetH - 32, 30);
  ctx.stroke();
  ctx.setLineDash([]);

  if (letter.region) drawStamp(ctx, letter.region, { x: SHEET_X + SHEET_W - 34, y: sheetY + 36, color: v(t.stamp), font });

  // To. → 본문 → 사진 → From. → 보낸 날
  ctx.textBaseline = "middle";
  ctx.font = `${p.size}px ${font}`;
  const ink = v("--letter-ink");
  let y = sheetY + PAD;
  const write = (lines: string[], align: "left" | "right" = "left") => {
    ctx.fillStyle = ink;
    ctx.textAlign = align;
    lines.forEach((s, i) => ctx.fillText(s, align === "left" ? TEXT_X : TEXT_X + TEXT_W, y + (i + 0.5) * p.line));
    y += lines.length * p.line;
  };
  const toEnd = y + Math.max(p.to.length * p.line, 96) + 20;
  write(p.to);
  y = toEnd;
  ctx.fillStyle = v(t.rule);
  for (let i = 1; i <= p.bodyLines; i++) ctx.fillRect(TEXT_X, y + i * p.line - 3, TEXT_W, 3);
  const bodyEnd = y + p.bodyLines * p.line;
  write(p.body);
  y = bodyEnd;
  if (photo) {
    y += 32;
    const l = normalizeLayout(layout), cover = Math.max(TEXT_W / photo.naturalWidth, photoH / photo.naturalHeight) * l.scale;
    const pw = photo.naturalWidth * cover, ph = photo.naturalHeight * cover;
    ctx.save();
    box(TEXT_X, y, TEXT_W, photoH, 28);
    ctx.clip();
    ctx.drawImage(photo, TEXT_X + (TEXT_W - pw) * l.x, y + (photoH - ph) * l.y, pw, ph);
    ctx.restore();
    y += photoH;
  }
  y += 28;
  write(p.from, "right");
  if (letter.date) {
    ctx.font = `33px ${font}`;
    ctx.fillStyle = v("--letter-sub");
    ctx.fillText(letter.date, TEXT_X + TEXT_W, y + 30);
  }
  ctx.textAlign = "center";
  ctx.font = `55px ${font}`;
  ctx.fillStyle = v("--gold");
  ctx.shadowColor = v("--gold-haze");
  ctx.shadowBlur = 28;
  ctx.fillText("milero", W / 2, frameY + frameH + 74);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob 실패"))), "image/png"));
}

/** 배경: 밤하늘 → 별 → 눈 마을 → (전구 줄) → 내리는 눈 */
function drawNight(ctx: CanvasRenderingContext2D, v: (n: string) => string, H: number, village: HTMLImageElement) {
  let seed = 1225; // 늘 같은 자리
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const haze = (x: number, y: number, r: number, color: string, alpha: number) => { // color 는 #rrggbb. 끝색도 같은 색이라야 가장자리가 까매지지 않아요
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, `${color}00`);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  };
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  const stops: [number, string][] = BACKDROP === "stars"
    ? [[0, "#0c2234"], [0.36, "#123a52"], [0.58, "#0d2a3e"], [0.78, "#081b29"], [1, "#05111b"]]
    : [[0, "#0a1b33"], [0.35, "#123a5c"], [0.7, "#1f5a7a"], [1, "#2b6a86"]]; // 아래로 갈수록 눈 마을 뒤 하늘색과 이어져요
  stops.forEach(([at, color]) => sky.addColorStop(at, color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = v("--on-dark");
  for (let i = 0; i < H / 16; i++) {
    ctx.globalAlpha = 0.2 + rnd() * 0.6;
    ctx.beginPath(); ctx.arc(rnd() * W, rnd() * (H - SHOW), 1 + rnd() * 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (BACKDROP === "stars") return;
  if (village.naturalWidth) ctx.drawImage(village, 0, H - VILLAGE.h, VILLAGE.w, VILLAGE.h);

  if (BACKDROP === "lights") drawLights(ctx, v, haze);
  // 내리는 눈: 멀리 있는 건 작고 또렷하게, 가까운 건 크고 흐리게
  for (let i = 0; i < H / 22; i++) haze(rnd() * W, rnd() * H, i % 7 ? 4 + rnd() * 6 : 16 + rnd() * 18, "#ffffff", i % 7 ? 0.85 : 0.35);
}

/** 전구 줄 두 가닥 */
function drawLights(ctx: CanvasRenderingContext2D, v: (n: string) => string, haze: (x: number, y: number, r: number, color: string, alpha: number) => void) {
  const colors = [v("--gold"), "#ff7a66", "#8fe3b0", "#9cc9ff"], wire = "#0b2016";
  for (const [x0, y0, x1, y1, sag] of [[-20, 30, 600, 24, 120], [560, 20, 1110, 60, 105]]) {
    const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * sag];
    ctx.strokeStyle = wire;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) ctx.lineTo(...at(t));
    ctx.stroke();
    for (let i = 1; i < 8; i++) {
      const [x, y] = at(i / 8), color = colors[(i + (x0 > 0 ? 2 : 0)) % 4];
      haze(x, y + 24, 70, color, 0.55);
      ctx.fillStyle = wire;
      ctx.fillRect(x - 7, y - 2, 14, 14);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(x, y + 28, 13, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
      ctx.beginPath(); ctx.ellipse(x - 4, y + 22, 4, 7, 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** 편지지 테두리와 옷마다 다른 꾸밈 (LetterSheet.module.css 의 ::before · ::after 를 3배로) */
function drawPaper(ctx: CanvasRenderingContext2D, paper: KeptLetter["paper"], v: (n: string) => string, y: number, h: number) {
  const x = SIDE, w = W - SIDE * 2;
  const dot = (cx: number, cy: number, r: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); };
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = v(PAPER_TOKENS[paper].frame);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 64);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 64);
  ctx.clip();
  if (paper === "MILO_ELF") {
    ctx.strokeStyle = v("--paper-sheen");
    ctx.lineWidth = 28;
    for (let i = -h; i < w; i += 57) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.stroke(); }
  } else if (paper === "MILO_SNOWMAN") {
    for (let j = 0; j * 24 < h; j++) for (let i = j % 2; i * 24 < w; i += 2) dot(x + i * 24 + 12, y + j * 24 + 12, j % 2 ? 3 : 5, v("--snow"));
  } else if (paper === "MILO_REINDEER") {
    ctx.strokeStyle = v("--paper-reindeer-deep");
    ctx.lineWidth = 12;
    for (let j = 0; j < h + 40; j += 36) {
      ctx.beginPath();
      for (let i = 0; i * 20 <= w + 20; i++) ctx.lineTo(x + i * 20, y + j + (i % 2 ? 0 : 18));
      ctx.stroke();
    }
  } else if (paper === "MILO_BUNGEO") {
    ctx.strokeStyle = v("--paper-bungeo-deep");
    ctx.lineWidth = 3;
    for (let j = 0; j * 30 < h + 30; j++) for (let i = 0; i * 48 < w + 48; i++) { ctx.beginPath(); ctx.arc(x + i * 48 + (j % 2) * 24, y + j * 30, 23, 0, Math.PI); ctx.stroke(); }
  }
  ctx.restore();

  if (paper === "MILO_ELF") {
    ctx.fillStyle = v("--paper-holly");
    for (const [cx, turn] of [[x + 62, 0.35], [x + 142, -0.35]]) { ctx.beginPath(); ctx.ellipse(cx, y + 8, 46, 22, turn, 0, Math.PI * 2); ctx.fill(); }
    for (const [cx, cy] of [[102, 8], [84, 26], [120, 28]]) dot(x + cx, y + cy, 14, v("--red"));
  } else if (paper === "MILO_SANTA") {
    const n = 16, r = w / n / 2 + 4;
    for (let i = 0; i < n; i++) dot(x + (i + 0.5) * (w / n), y + 6, r, v("--snow"));
    ctx.fillStyle = v("--gold");
    ctx.beginPath(); ctx.roundRect(W / 2 - 48, y + h - 44, 96, 58, 14); ctx.fill();
    ctx.fillStyle = v("--paper-santa-deep");
    ctx.fillRect(W / 2 - 34, y + h - 31, 68, 32);
  } else if (paper === "MILO_SNOWMAN") {
    const colors = [v("--red"), v("--paper-holly")];
    ctx.save();
    ctx.translate(x - 14, y + 44);
    ctx.rotate(-0.16);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = colors[i % 2]; ctx.fillRect(i * 34, 0, 34, 48); }
    ctx.rotate(0.3);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = colors[i % 2]; ctx.fillRect(48, 40 + i * 20, 48, 20); }
    ctx.restore();
  } else if (paper === "MILO_REINDEER") {
    ctx.save();
    ctx.shadowColor = v("--red");
    ctx.shadowBlur = 44;
    dot(W / 2, y + 2, 40, v("--red"));
    ctx.restore();
    dot(W / 2 - 13, y - 13, 9, v("--snow"));
  }
}

/** 오른쪽 위 우체국 소인. x 는 오른쪽 끝 */
function drawStamp(ctx: CanvasRenderingContext2D, region: string, { x, y, color, font }: { x: number; y: number; color: string; font: string }) {
  ctx.save();
  ctx.font = `33px ${font}`;
  const lines = wrapLines(region, 240, (s) => ctx.measureText(s).width);
  const w = Math.max(130, ...lines.map((l) => ctx.measureText(l).width)) + 48, h = 66 + lines.length * 40;
  ctx.translate(x - w / 2, y + h / 2);
  ctx.rotate(-0.087);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 4;
  for (const inset of [0, 9]) { ctx.beginPath(); ctx.roundRect(-w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2, 26 - inset); ctx.stroke(); }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `22px ${font}`;
  ctx.fillText("보낸 곳", 0, -h / 2 + 29);
  ctx.fillRect(-w / 2 + 26, -h / 2 + 45, w - 52, 2);
  ctx.font = `33px ${font}`;
  lines.forEach((l, i) => ctx.fillText(l, 0, -h / 2 + 72 + i * 40));
  ctx.restore();
}
