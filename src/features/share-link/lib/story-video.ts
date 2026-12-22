/**
 * 편지 받기 스토리 카드 · 영상 (#195). 1080×1920, 위에서부터
 * 픽셀 글씨(보통 굵기) 「Merry Christmas!」 · 「✦ 요정 N명이 함께하는 중 ✦」 · 「링크」(링크 스티커 자리) · 동그란 눈섬(트리 + 요정 넷).
 * 영상(8초, MP4 H.264)에서는 요정이 콩콩 뛰고 트리 불빛이 반짝이고 눈이 내려요. 앞 요정 둘이 차례로 말풍선을 띄워요
 * (왼쪽 「○○님이 마일섬에 초대했어요」 → 오른쪽 「링크를 눌러 편지를 남겨요!」).
 * - 섬은 C05 와 같은 3D 눈섬(seasons/christmas/arrival-island)을 화면에 붙이지 않은 canvas 에 한 장면씩 그려 2D 카드에 얹어요
 * - 영상은 브라우저 안에서 WebCodecs 로 만들어요(mediabunny). 만들 수 없는 브라우저 · WebGL 이 없으면 그림 카드(PNG)로 대신해요
 * - 색은 화면의 CSS 토큰을 읽어요. three · mediabunny 는 이 카드를 그릴 때만 받아요
 */
import { drawStoryCard } from "@/shared/lib/story-card";

export type InviteCard = { name: string; count: number | null };

const W = 1080;
const H = 1920;
export const STORY_SECONDS = 8;
const FPS = 30;
const STILL_AT = 2.2; // 그림 카드는 첫 말풍선이 떠 있는 때
// 섬: 1080×860 으로 그려 0.8 배로 얹어요. 위아래 · 양옆을 비워 스토리 화면 가장자리(글자 · 버튼)에 가리지 않게
const ISLAND_W = 1080, ISLAND_H = 860, ISLAND_K = 0.8, ISLAND_X = (W - ISLAND_W * ISLAND_K) / 2, ISLAND_Y = 1090;
const BUBBLES = [
  { elf: 1, from: 0.7, to: 3.7 }, // 왼쪽 앞 (산타)
  { elf: 2, from: 4.1, to: 7.3 }, // 오른쪽 앞 (루돌프)
] as const;

const BUBBLE_SIZE = 30, BUBBLE_MAX = 620; // 말풍선 글씨 크기 · 글줄 최대 폭
const ease = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // 살짝 넘쳤다 돌아오기
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));

/** 같은 씨앗이면 늘 같은 자리 (눈) */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** 카드 한 장면을 그리는 도구. WebGL 이 없으면 null */
async function createStory(card: InviteCard, themeEl: Element) {
  const css = getComputedStyle(themeEl);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const font = v("--font-ui") || "sans-serif";
  const { createStoryIsland } = await import("@/seasons/christmas/arrival-island");
  const gl = Object.assign(document.createElement("canvas"), { width: ISLAND_W, height: ISLAND_H });
  const island = createStoryIsland(gl, ISLAND_W, ISLAND_H);
  if (!island) return null;
  await Promise.all([document.fonts?.load(`121px ${font}`), document.fonts?.load(`33px ${font}`)]).catch(() => {});

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const ground = v("--night-ground") || "#08121b", gold = v("--gold") || "#f5c451", lamp = v("--lamp") || "#ffb54d";
  const onDark = v("--on-dark") || "#ffffff";

  // 눈: 저마다 다른 빠르기로 내려와요
  const rnd = seeded(1225);
  const flakes = Array.from({ length: 120 }, () => {
    const near = rnd() < 0.15;
    return { x: rnd() * W, y: rnd() * H, r: near ? 4 + rnd() * 4 : 1.4 + rnd() * 2.4, a: near ? 0.12 + rnd() * 0.15 : 0.2 + rnd() * 0.4, speed: near ? 70 + rnd() * 40 : 25 + rnd() * 35, sway: rnd() * 6 };
  });

  // 글씨 크기는 갈무리 픽셀이 뭉개지지 않게 11 의 배수로
  const fit11 = (text: string, weight: string, max: number, from: number) => {
    let size = from;
    for (; size > 22; size -= 11) {
      ctx.font = `${weight} ${size}px ${font}`;
      if (ctx.measureText(text).width <= max) break;
    }
    return size;
  };
  const titleSize = fit11("Christmas!", "400", 720, 121); // 보통 굵기(굵게는 너무 두꺼워요)
  const countText = card.count === null ? null : `요정 ${card.count.toLocaleString("ko-KR")}명이 함께하는 중`;
  const countSize = countText ? fit11(countText, "400", 640, 33) : 0;

  const sparkle = (x: number, y: number, r: number, alpha: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gold;
    ctx.shadowColor = gold;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i, d = i % 2 ? r * 0.28 : r;
      ctx.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  /** 말풍선: 요정 머리 위에 꼬리를 두고, 화면 밖으로 나가지 않게 옆으로 밀어요 */
  const bubble = (text: string, head: { x: number; y: number }, k: number, alpha: number) => {
    const size = BUBBLE_SIZE;
    ctx.font = `${size}px ${font}`;
    const bw = ctx.measureText(text).width + 48, bh = size + 32;
    const tipY = head.y - 14, by = tipY - 18 - bh;
    const bx = Math.min(W - 36 - bw, Math.max(36, head.x - bw / 2));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(head.x, tipY);
    ctx.scale(k, k);
    ctx.translate(-head.x, -tipY);
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = "#fff8ea";
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, bh / 2);
    ctx.moveTo(head.x - 16, by + bh - 1);
    ctx.lineTo(head.x, tipY);
    ctx.lineTo(head.x + 16, by + bh - 1);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#1c2733";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + bw / 2, by + bh / 2 + 2);
    ctx.restore();
  };
  // 이름이 길면 이름 끝을 「…」로 잘라 말풍선이 BUBBLE_MAX 안에 들어와요(이름은 최대 20자)
  ctx.font = `${BUBBLE_SIZE}px ${font}`;
  const invite = (name: string) => `${name}님이 마일섬에 초대했어요`;
  let first = invite(card.name);
  const chars = [...card.name];
  while (ctx.measureText(first).width > BUBBLE_MAX && chars.length > 1) {
    chars.pop();
    first = invite(`${chars.join("").trimEnd()}…`);
  }
  const lines = [first, "링크를 눌러 편지를 남겨요!"];

  const draw = (t: number) => {
    // 밤하늘 + 섬 뒤 따뜻한 불빛
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, 1490, 30, W / 2, 1490, 520);
    glow.addColorStop(0, lamp);
    glow.addColorStop(1, "transparent");
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 800, W, H - 800);
    ctx.globalAlpha = 1;
    ctx.fillStyle = onDark;
    for (const f of flakes) {
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc((f.x + Math.sin(t * 0.8 + f.sway) * 10 + W) % W, (f.y + t * f.speed) % H, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 글씨
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = onDark;
    ctx.font = `${titleSize}px ${font}`;
    ctx.fillText("Merry", W / 2, 520);
    ctx.fillText("Christmas!", W / 2, 520 + titleSize * 1.1);
    ctx.textBaseline = "middle";
    if (countText) {
      ctx.font = `${countSize}px ${font}`;
      const half = ctx.measureText(countText).width / 2;
      ctx.fillText(countText, W / 2, 760);
      sparkle(W / 2 - half - 40, 758, 16, 0.65 + 0.35 * Math.sin(t * 3));
      sparkle(W / 2 + half + 40, 758, 16, 0.65 + 0.35 * Math.sin(t * 3 + 1.7));
    }
    ctx.font = `33px ${font}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
    ctx.fillText("링크", W / 2, 945); // 「요정 N명」 줄과 트리 별 끝(약 1114) 사이 가운데

    // 섬
    island.render(t);
    ctx.drawImage(gl, ISLAND_X, ISLAND_Y, ISLAND_W * ISLAND_K, ISLAND_H * ISLAND_K);

    // 말풍선
    BUBBLES.forEach((b, i) => {
      if (t < b.from || t > b.to) return;
      const k = ease(clamp01((t - b.from) / 0.35));
      const alpha = Math.min(clamp01((t - b.from) / 0.15), clamp01((b.to - t) / 0.25));
      const h = island.headOf(b.elf);
      bubble(lines[i], { x: ISLAND_X + h.x * ISLAND_K, y: ISLAND_Y + h.y * ISLAND_K }, Math.max(0.4, k), alpha);
    });
  };
  return { canvas, draw, dispose: () => island.dispose() };
}

const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob 실패"))), "image/png"));

/** 그림 카드(PNG). 섬을 그릴 수 없으면 예전 바탕 그림 카드로 */
export async function drawInviteStill(card: InviteCard, themeEl: Element): Promise<Blob> {
  const story = await createStory(card, themeEl).catch(() => null);
  if (!story) return drawStoryCard({ name: card.name }, themeEl);
  try {
    story.draw(STILL_AT);
    return await png(story.canvas);
  } finally {
    story.dispose();
  }
}

/**
 * 영상(MP4). 이 브라우저가 H.264 로 만들 수 없거나 WebGL 이 없으면 null.
 * onProgress(0~1) 로 얼마나 만들었는지 알려요. signal 로 멈추면(화면을 닫으면) null
 */
export async function makeInviteVideo(card: InviteCard, themeEl: Element, onProgress: (p: number) => void, signal: AbortSignal): Promise<Blob | null> {
  const mb = await import("mediabunny");
  const bitrate = 10_000_000;
  if (!(await mb.canEncodeVideo("avc", { width: W, height: H, bitrate }).catch(() => false))) return null;
  const story = await createStory(card, themeEl).catch(() => null);
  if (!story) return null;
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
  const source = new mb.CanvasSource(story.canvas, { codec: "avc", bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: FPS });
  try {
    await output.start();
    const frames = STORY_SECONDS * FPS;
    for (let i = 0; i < frames; i++) {
      if (signal.aborted) {
        await output.cancel();
        return null;
      }
      story.draw(i / FPS);
      await source.add(i / FPS, 1 / FPS);
      if (i % 6 === 0) onProgress(i / frames);
    }
    await output.finalize();
    onProgress(1);
    const buffer = output.target.buffer;
    return buffer ? new Blob([buffer], { type: "video/mp4" }) : null;
  } catch {
    if (output.state !== "canceled" && output.state !== "finalized") await output.cancel().catch(() => {});
    return null;
  } finally {
    story.dispose();
  }
}
