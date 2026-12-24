import { photoStyle } from "@/entities/letter/lib/photo-layout";
import type { PhotoLayout } from "@/entities/letter/model";
import { type KeptLetter, PAPER_TOKENS } from "./kept-letter";

/**
 * 받은 편지 전부를 담은 HTML 파일 하나 (「편지 N통 모두 파일로 저장」). 인터넷 · 서버 · 로그인 없이 열려요.
 * - 글꼴 · 요정 그림 · 사진을 모두 파일 안에 넣어요. 바깥 주소는 하나도 없어요
 * - 펼치기는 <details> 라 스크립트가 없어요. CSP 로 스크립트 · 바깥 요청도 막아서, 편지 글에 무엇이 적혀 있어도 글자로만 보여요
 * - 화면(ui/LetterBook)과 같은 모양이지만 앱의 CSS 는 파일에 없어서 여기에 따로 적어요. 색은 theme.css 토큰을 읽어 :root 에 넣어요
 */
export type BookLetter = KeptLetter & {
  elf: string; // 요정 그림 (data:)
  photo: { src: string | null; layout: PhotoLayout | null } | null; // src null = 사진을 못 담았어요
};

const TOKENS = [...new Set([
  "--gold", "--gold-light", "--gold-haze", "--on-dark", "--on-dark-sub", "--on-dark-faint", "--snow", "--red", "--letter-ink", "--letter-sub", "--sky-gradient",
  "--paper-holly", "--paper-sheen", "--paper-santa-deep", "--paper-reindeer-deep", "--paper-bungeo-deep",
  ...Object.values(PAPER_TOKENS).flatMap((t) => Object.values(t)),
])];

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function toDataUrl(src: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const res = await fetch(src);
  if (!res.ok) throw new Error(`${src} 응답 ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const FONTS = [
  [400, new URL("../../../app/fonts/galmuri11.woff2", import.meta.url).href],
  [700, new URL("../../../app/fonts/galmuri11-bold.woff2", import.meta.url).href],
] as const;

/** 글꼴을 못 받으면 글꼴 없이 만들어요. 편지를 담는 게 먼저예요 */
async function fontFaces(): Promise<string> {
  const faces = await Promise.all(FONTS.map(async ([weight, src]) => {
    const data = await toDataUrl(src).catch(() => null);
    return data && `@font-face{font-family:G;font-weight:${weight};src:url(${data.replace(/^data:[^;,]*/, "data:font/woff2")}) format("woff2")}`;
  }));
  return faces.filter(Boolean).join("\n");
}

export async function buildLettersHtml({ name, letters, island, themeEl }: {
  name: string;
  letters: BookLetter[];
  island: string | null; // 맨 위 섬 그림 (data:)
  themeEl: Element;
}): Promise<Blob> {
  const css = getComputedStyle(themeEl);
  const tokens = TOKENS.map((t) => `${t}:${css.getPropertyValue(t).trim()}`).join(";");
  // 같은 옷은 그림이 같아서 한 번만 넣어요
  const elves = [...new Set(letters.map((l) => l.elf))];
  const regions = new Set(letters.map((l) => l.region).filter(Boolean)).size;
  const title = `${escapeHtml(name)}의 2026 크리스마스 마일섬`;
  // 문자열을 이어 붙이지 않고 조각으로 넘겨요. 편지가 많으면 한 문자열로는 메모리를 두 배로 써요
  return new Blob([
    `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
<title>${title}</title>
<style>
`, await fontFaces(), `
:root{${tokens}}
${elves.map((src, i) => `.e${i}{background-image:url(${src})}`).join("\n")}
${STYLE}
</style>
</head>
<body>
<main>
<header>
<p class="merry">Merry Christmas!</p>
<h1>${escapeHtml(name)}의 2026<br>크리스마스 마일섬</h1>
<p class="sub">2026년 12월 25일 0시에 열린 편지들이에요</p>
${island ? `<img class="island" src="${island}" alt="">` : ""}
<div class="stats"><span>편지 <b>${letters.length}</b>통</span>${regions ? `<span>지역 <b>${regions}</b>곳</span>` : ""}</div>
</header>
<p class="hint">요정을 누르면 편지가 열려요</p>
<section class="grid">
`, ...letters.map((l) => letterHtml(l, elves.indexOf(l.elf))), `</section>
<footer>milero</footer>
</main>
</body>
</html>
`], { type: "text/html" });
}

function letterHtml(l: BookLetter, elf: number): string {
  const from = escapeHtml(l.from), region = escapeHtml(l.region);
  const s = photoStyle(l.photo?.layout);
  const photo = !l.photo ? "" : l.photo.src
    ? `<div class="photo"><img src="${l.photo.src}" alt="편지에 붙인 사진" style="object-position:${s.objectPosition};transform:${s.transform};transform-origin:${s.transformOrigin}"></div>`
    : `<div class="photo none">사진을 담지 못했어요</div>`;
  return `<details class="elf">
<summary><i class="e${elf}"></i><b>${from}</b><small>${region}</small></summary>
<article class="paper ${l.paper}"><div class="sheet">
${region && `<span class="stamp"><i>보낸 곳</i>${region}</span>`}
<p class="to">To. ${escapeHtml(l.to)}</p>
<p class="body">${escapeHtml(l.content)}</p>
${photo}
<p class="from">From. ${from}</p>
${l.date && `<p class="date">${l.date}</p>`}
</div></article>
</details>
`;
}

const paperVars = Object.entries(PAPER_TOKENS)
  .map(([code, t]) => `.${code}{--frame:var(${t.frame});--stitch:var(${t.stitch});--sheet:var(${t.sheet});--rule:var(${t.rule});--stamp:var(${t.stamp})}`).join("\n");

const STYLE = `*{box-sizing:border-box;margin:0}
html{background:#05111b}
body{min-height:100vh;font-family:G,system-ui,sans-serif;color:var(--on-dark);word-break:keep-all;-webkit-text-size-adjust:100%}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(1px 1px at 12% 8%,#fff8 50%,transparent),radial-gradient(1.5px 1.5px at 78% 14%,#fff9 50%,transparent),radial-gradient(1px 1px at 40% 30%,#fff6 50%,transparent),radial-gradient(1.5px 1.5px at 88% 46%,#fff7 50%,transparent),radial-gradient(1px 1px at 22% 62%,#fff6 50%,transparent),radial-gradient(1.5px 1.5px at 64% 80%,#fff7 50%,transparent),var(--sky-gradient)}
main{max-width:520px;margin:0 auto;padding:40px 18px 56px}
header{text-align:center}
.merry{color:var(--gold);font-size:15px;letter-spacing:.06em;text-shadow:0 0 14px var(--gold-haze)}
h1{margin-top:10px;font-size:26px;line-height:36px;font-weight:700;color:var(--gold-light);overflow-wrap:anywhere}
.sub{margin-top:8px;font-size:14px;line-height:22px;color:var(--on-dark-sub)}
.island{display:block;width:min(100%,400px);margin:4px auto 0}
.stats{display:flex;justify-content:center;gap:8px;margin-top:4px}
.stats span{padding:5px 14px;border:1px solid rgba(242,192,99,.5);border-radius:999px;background:rgba(8,27,41,.6);font-size:13px;line-height:18px}
.stats b{color:var(--gold)}
.hint{margin:30px 0 14px;text-align:center;font-size:13px;color:var(--on-dark-sub)}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;grid-auto-flow:dense}
summary{display:flex;flex-direction:column;align-items:center;gap:2px;height:100%;padding:10px 4px 12px;border:1px solid rgba(201,220,240,.14);border-radius:18px;background:rgba(16,48,74,.55);text-align:center;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary i{width:88px;height:88px;background:center/contain no-repeat;filter:drop-shadow(0 6px 8px rgba(0,0,0,.35))}
summary b{max-width:100%;font-size:14px;line-height:20px;overflow-wrap:anywhere}
summary small{font-size:11px;line-height:15px;color:var(--on-dark-sub)}
.elf[open]{grid-column:1/-1}
.elf[open] summary{flex-direction:row;gap:10px;height:auto;padding:6px 14px;border-color:rgba(242,192,99,.6);text-align:left}
.elf[open] summary i{flex:none;width:60px;height:60px}
.elf[open] summary small{margin-left:auto;text-align:right}
.elf[open] summary::after{content:"접기";flex:none;font-size:12px;color:var(--gold)}
.paper{position:relative;margin-top:16px;padding:14px;border-radius:25px;color:var(--letter-ink);background:var(--pattern,none),var(--frame);box-shadow:0 10px 30px rgba(0,0,0,.35)}
.paper::before,.paper::after{content:"";position:absolute;pointer-events:none}
.sheet{position:relative;display:flex;flex-direction:column;gap:12px;padding:20px 20px 22px;border-radius:16px;background:var(--sheet)}
.sheet::before{content:"";position:absolute;inset:6px;border:1.5px dashed var(--stitch);border-radius:12px;pointer-events:none}
.stamp{position:absolute;top:14px;right:14px;display:flex;flex-direction:column;align-items:center;gap:1px;max-width:112px;padding:4px 9px 5px;border:1.5px solid var(--stamp);border-radius:10px;box-shadow:inset 0 0 0 2px var(--sheet),inset 0 0 0 3px var(--stamp);transform:rotate(-5deg);opacity:.82;font-size:12px;line-height:16px;text-align:center;color:var(--stamp)}
.stamp i{padding-bottom:1px;border-bottom:1px dashed currentColor;font-size:10px;line-height:13px;font-style:normal;letter-spacing:.08em}
.to,.body,.from{font-size:16px;line-height:28px;overflow-wrap:anywhere}
.to{min-height:46px;padding:12px 112px 0 0}
.body{min-height:112px;white-space:pre-wrap;background-image:repeating-linear-gradient(180deg,transparent 0 27px,var(--rule) 27px 28px)}
.photo{aspect-ratio:16/9;overflow:hidden;border-radius:12px;background:#eef2f0}
.photo img{display:block;width:100%;height:100%;object-fit:cover}
.none{display:grid;place-items:center;font-size:14px;color:var(--letter-sub)}
.from,.date{align-self:flex-end}
.date{margin-top:-8px;font-size:12px;line-height:18px;color:var(--letter-sub)}
footer{margin-top:40px;text-align:center;font-size:22px;line-height:28px;color:var(--gold)}
${paperVars}
.MILO_ELF{--pattern:repeating-linear-gradient(45deg,transparent 0 10px,var(--paper-sheen) 10px 20px)}
.MILO_ELF::before{top:-10px;left:14px;width:56px;height:34px;background:radial-gradient(circle at 28px 17px,var(--red) 0 4.5px,transparent 5px),radial-gradient(circle at 21px 22px,var(--red) 0 4.5px,transparent 5px),radial-gradient(circle at 34px 23px,var(--red) 0 4.5px,transparent 5px),radial-gradient(ellipse 15px 7px at 13px 13px,var(--paper-holly) 0 96%,transparent),radial-gradient(ellipse 15px 7px at 43px 13px,var(--paper-holly) 0 96%,transparent)}
.MILO_SANTA{padding-top:26px;--pattern:linear-gradient(180deg,transparent 0 calc(100% - 26px),var(--paper-santa-deep) calc(100% - 26px) calc(100% - 6px),transparent calc(100% - 6px))}
.MILO_SANTA::before{top:-9px;left:0;right:0;height:30px;border-radius:25px 25px 0 0;background:radial-gradient(circle at 12px 12px,var(--snow) 0 11px,transparent 11.5px) 0 0/24px 24px repeat-x,linear-gradient(var(--snow),var(--snow)) 0 12px/100% 18px no-repeat}
.MILO_SANTA::after{bottom:3px;left:50%;width:34px;height:24px;transform:translateX(-50%);border:4px solid var(--gold);border-radius:5px;background:var(--paper-santa-deep)}
.MILO_SNOWMAN{--pattern:radial-gradient(circle,var(--snow) 0 1.8px,transparent 2.2px) 0 0/18px 18px,radial-gradient(circle,var(--snow) 0 1px,transparent 1.4px) 9px 9px/18px 18px}
.MILO_SNOWMAN::before{top:8px;left:-8px;width:96px;height:18px;border-radius:6px;transform:rotate(-9deg);background:repeating-linear-gradient(90deg,var(--red) 0 12px,var(--paper-holly) 12px 24px)}
.MILO_SNOWMAN::after{top:20px;left:10px;width:18px;height:34px;border-radius:4px 4px 2px 2px;transform:rotate(8deg);background:repeating-linear-gradient(180deg,var(--red) 0 8px,var(--paper-holly) 8px 16px)}
.MILO_REINDEER{--pattern:linear-gradient(135deg,var(--paper-reindeer-deep) 25%,transparent 25%) -8px 0/16px 16px,linear-gradient(225deg,var(--paper-reindeer-deep) 25%,transparent 25%) -8px 0/16px 16px}
.MILO_REINDEER::before{top:-13px;left:50%;width:30px;height:30px;border-radius:50%;transform:translateX(-50%);background:radial-gradient(circle at 34% 32%,var(--snow) 0 3px,var(--red) 4.5px);box-shadow:0 0 16px var(--red)}
.MILO_BUNGEO{--pattern:radial-gradient(circle at 50% 0,transparent 0 7px,var(--paper-bungeo-deep) 7.5px 8.5px,transparent 9px) 0 0/18px 11px}
@media print{.elf{grid-column:1/-1;break-inside:avoid}}`;
