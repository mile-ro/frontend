/**
 * 픽셀 아이콘 (#124). 밤 섬 화면 · 시트 · 팝업에 쓰는 도트 그림이에요. 칸 하나가 1px 사각형이고 가장자리를 흐리지 않아요(crispEdges).
 * 글자 한 개 = 칸 한 개. 「.」은 빈칸, 나머지 글자는 아래 색(CSS 토큰)으로 칠해요. 「c」는 글자색(currentColor)을 따라가요
 * 새 아이콘은 같은 폭의 줄을 위에서 아래로 적으면 돼요
 */
const INK: Record<string, string> = {
  c: "currentColor",
  k: "var(--pixel-ink)", // 테두리: 밤하늘 남색 (theme.css)
  w: "var(--paper-cream)",
  s: "var(--paper-kraft)",
  r: "var(--dark-red)",
  d: "var(--paper-santa-deep)",
  g: "var(--gold)",
  y: "var(--gold-light)",
  e: "var(--paper-holly)",
  n: "var(--paper-elf)",
  b: "var(--paper-reindeer)",
  i: "var(--paper-snow)",
};

const ICONS = {
  // 플레이어: 마일로 얼굴(뾰족 귀 + 초록 모자)
  player: [
    ".....nn.....",
    "....neen....",
    "...neeeen...",
    "..nnnnnnnn..",
    "s.swwwwwws.s",
    "sswkwwwwkwss",
    ".swwwwwwwws.",
    "..swwrrwws..",
    "...ssssss...",
    "..eeeeeeee..",
    ".eeeeyyeeee.",
    ".eeeeeeeeee.",
  ],
  // 마일스톤: 금별
  milestone: [
    ".....gg.....",
    ".....yg.....",
    "....gyyg....",
    "gggggyygggg.",
    ".gyyyyyyygd.",
    "..gyyyyygd..",
    "...gyyyyg...",
    "...gyggyg...",
    "..gyg..gyg..",
    "..gg....gd..",
    ".gd......gd.",
    "............",
  ],
  // 빨간 봉투 (편지 수)
  envelope: [
    "............",
    "............",
    "rrrrrrrrrrrr",
    "rwrrrrrrrrwr",
    "rrwrrrrrrwrr",
    "rrrwwrrwwrrr",
    "rrrrrggrrrrr",
    "rrrrrggrrrrr",
    "rrrrrrrrrrrr",
    "dddddddddddd",
    "............",
    "............",
  ],
  // 상아색 봉투 + 금 봉인 (섬 헤더 편지 수). 크림 버튼과 같은 색이라 튀지 않아요
  mail: [
    "............",
    "............",
    "wwwwwwwwwwww",
    "wswwwwwwwwsw",
    "wwsswwwwssww",
    "wwwwsyyswwww",
    "wwwwwggwwwww",
    "wwwwwwwwwwww",
    "wwwwwwwwwwww",
    "ssssssssssss",
    "............",
    "............",
  ],
  // 크림 봉투 (편지 받기 · 열기)
  letter: [
    "............",
    "............",
    "kkkkkkkkkkkk",
    "kwswwwwwwswk",
    "kwwsswwsswwk",
    "kwwwwrrwwwwk",
    "kwwwrggrwwwk",
    "kwwwwrrwwwwk",
    "kwwwwwwwwwwk",
    "kkkkkkkkkkkk",
    "............",
    "............",
  ],
  // 장식 (마일스톤 장식): 눈 덮인 나무
  tree: [
    ".....ww.....",
    "....wwww....",
    "....eeee....",
    "...wwwwww...",
    "...eeeeee...",
    "..eegeeree..",
    "..wwwwwwww..",
    ".eeeeeeeeee.",
    "eereeeegeeee",
    "eeeeeeeeeeee",
    ".....bb.....",
    ".....bb.....",
  ],
  // 스토리 카드: 세로 카드 + 별
  story: [
    "..kkkkkkkk..",
    "..kiiiiiik..",
    "..kiiigiik..",
    "..kiigygik..",
    "..kiiigiik..",
    "..kiiiiiik..",
    "..kwwwwwwk..",
    "..kwwwwwwk..",
    "..kiiiiiik..",
    "..kirrriik..",
    "..kiiiiiik..",
    "..kkkkkkkk..",
  ],
  // 링크
  link: [
    "............",
    "......cccc..",
    ".....c....c.",
    ".....c....c.",
    "....c.cc..c.",
    "...c.c..cc..",
    "..cc..c.c...",
    ".c..cc.c....",
    ".c....c.....",
    ".c....c.....",
    "..cccc......",
    "............",
  ],
  back: [
    "............",
    "....c.......",
    "...cc.......",
    "..ccc.......",
    ".cccccccccc.",
    "cccccccccccc",
    ".cccccccccc.",
    "..ccc.......",
    "...cc.......",
    "....c.......",
    "............",
    "............",
  ],
  close: [
    "............",
    ".cc......cc.",
    ".ccc....ccc.",
    "..ccc..ccc..",
    "...cccccc...",
    "....cccc....",
    "....cccc....",
    "...cccccc...",
    "..ccc..ccc..",
    ".ccc....ccc.",
    ".cc......cc.",
    "............",
  ],
  key: [
    "............",
    ".ggg........",
    "gyyyg.......",
    "gy.yg.......",
    "gyyygggggg..",
    ".ggg.yyyyyg.",
    "......gg.gg.",
    "......g..g..",
    "............",
    "............",
    "............",
    "............",
  ],
  snow: [
    ".....c......",
    "...c.c.c....",
    "....ccc.....",
    ".c..ccc..c..",
    "..c..c..c...",
    "cccccccccc..",
    "..c..c..c...",
    ".c..ccc..c..",
    "....ccc.....",
    "...c.c.c....",
    ".....c......",
    "............",
  ],
  // 소리 켜짐: 상아색 스피커 + 금빛 소리 물결 (섬 BGM)
  soundOn: [
    "............",
    "......w.....",
    ".....ww..y..",
    "....www...y.",
    "wwwwwww.y..y",
    "wwwwwww..y.y",
    "wwwwwww..y.y",
    "wwwwwww.y..y",
    "....www...y.",
    ".....ww..y..",
    "......w.....",
    "............",
  ],
  // 소리 꺼짐: 같은 스피커 + 글자색 ×
  soundOff: [
    "............",
    "......w.....",
    ".....ww.....",
    "....www.....",
    "wwwwwww.c..c",
    "wwwwwww..cc.",
    "wwwwwww..cc.",
    "wwwwwww.c..c",
    "....www.....",
    ".....ww.....",
    "......w.....",
    "............",
  ],
} satisfies Record<string, string[]>;

export type PixelIconName = keyof typeof ICONS;

/** 캔버스(스토리 카드 등)에 그릴 픽셀 아이콘 SVG 주소. 색 토큰은 el 기준으로 풀어서 넣어요 */
export function pixelIconUrl(name: PixelIconName, el: Element, size = 240) {
  const css = getComputedStyle(el);
  const color = (c: string) => {
    const token = INK[c]?.match(/^var\((--[a-z-]+)\)$/)?.[1];
    return token ? css.getPropertyValue(token).trim() : css.color;
  };
  const rows = ICONS[name];
  const rects = rows.flatMap((row, y) => [...row].map((c, x) => (c === "." ? "" : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${color(c)}"/>`)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${(size * rows.length) / rows[0].length}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rects.join("")}</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

export function PixelIcon({ name, size = 20, className, label }: { name: PixelIconName; size?: number; className?: string; label?: string }) {
  const rows = ICONS[name];
  const w = rows[0].length, h = rows.length;
  const rects: { x: number; y: number; n: number; c: string }[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (c === ".") continue;
      const prev = rects[rects.length - 1];
      if (prev && prev.y === y && prev.c === c && prev.x + prev.n === x) prev.n++; // 같은 색 이웃 칸은 한 사각형으로
      else rects.push({ x, y, n: 1, c });
    }
  });
  return (
    <svg
      width={size} height={(size * h) / w} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges"
      className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    >
      {rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.n} height={1} style={{ fill: INK[r.c] ?? "currentColor" }} />)}
    </svg>
  );
}
