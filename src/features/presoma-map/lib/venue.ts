import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PLACES, type PlaceId } from "@/entities/presoma/model";
import { coastBulbs, halo } from "@/entities/christmas-map/night-lights";
import { christmasTree } from "@/seasons/christmas/xmas-tree";

/**
 * 행사장의 움직이지 않는 것 전부: 섬 · 바다 · 벽 · 단상 · 가구 · 부스 · 나무 · 가로등 · 조명.
 * 좌표는 배치도 시안 그대로예요. K(1.2)는 위치와 벽에만 곱하고 가구 · 부스 크기에는 곱하지 않아요.
 * 같은 재질의 메시는 하나로 합쳐요(드로 콜).
 */
const K = 1.2;
const INK = "#17324a"; // 간판 글자 남색

/** 팀 색 바탕 위 글자색: 흰색과 남색 중 명암비가 큰 쪽(노랑 · 하늘 · 주황 · 분홍은 남색, 초록 · 보라는 흰색) */
function onColor(bg: string) {
  const L = (hex: string) => { const { r, g, b } = new T.Color(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05; }; // Color 는 선형 RGB 라 그대로 상대 휘도예요
  const l = L(bg);
  return 1.05 / l >= l / L(INK) ? "#fff" : INK;
}

/* 섬 둘레: 네모에 가까운 타원에 물결을 더한 모양. t 는 각, k 는 가운데(0)에서 가장자리(1)까지 */
const A = 19.8 * K, B = 11.2 * K, CZ = -0.7 * K;
export function rim(t: number, k: number): [number, number] {
  const c = Math.abs(Math.cos(t)) / A, s = Math.abs(Math.sin(t)) / B;
  const edge = (c ** 4 + s ** 4) ** -0.25 * (1 + 0.022 * Math.sin(t * 5 + 1) + 0.016 * Math.sin(t * 11 + 2) + 0.009 * Math.sin(t * 19));
  return [Math.cos(t) * edge * k, CZ + Math.sin(t) * edge * k];
}

export type Venue = {
  /** 눌러서 장소를 고르는 투명 상자(장면에는 안 넣어요). userData.place */
  hits: T.Mesh[];
  /** 전구 반짝임 */
  update(seconds: number): void;
  /** 표지판 글자를 다시 그려요(웹 글꼴이 늦게 올 때) */
  redrawSigns(font: string): void;
  /** 꼬마전구 점 크기(px). 화면 크기에 맞춰요 */
  setBulbSize(px: number): void;
};

export function buildVenue(scene: T.Scene, font: string): Venue {
  const root = new T.Group(); // 합칠 메시
  const shell = new T.Group(); // 벽 · 단상: 위치와 폭까지 K 배
  shell.scale.set(K, 1, K);
  root.add(shell);

  const mats = new Map<string, T.Material>();
  const cached = <M extends T.Material>(key: string, make: () => M) => (mats.get(key) as M) ?? (mats.set(key, make()).get(key) as M);
  const mat = (c: string) => cached(c, () => new T.MeshStandardMaterial({ color: c, roughness: 0.82 }));
  const glow = (c: string) => cached("glow" + c, () => new T.MeshBasicMaterial({ color: c }));

  const G = {
    box: new T.BoxGeometry(1, 1, 1),
    ball: new T.SphereGeometry(1, 20, 14),
    cyl: new T.CylinderGeometry(1, 1, 1, 18),
    cone: new T.ConeGeometry(1, 1, 18),
    cone7: new T.ConeGeometry(1, 1, 7),
  };
  type M = string | T.Material;
  function add(par: T.Object3D, shape: keyof typeof G, m: M, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
    const o = new T.Mesh(G[shape], typeof m === "string" ? mat(m) : m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.rotation.set(rx, ry, rz);
    par.add(o);
    return o;
  }
  /** y 는 바닥 기준 */
  const box = (par: T.Object3D, m: M, x: number, y: number, z: number, w: number, h: number, d: number) => add(par, "box", m, x, y + h / 2, z, w, h, d);
  const grp = (x: number, y: number, z: number, ry = 0, s = 1) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    g.scale.setScalar(s);
    root.add(g);
    return g;
  };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* 섬 */
  {
    const N = 132, pos: number[] = [], col: number[] = [];
    const v = (x: number, y: number, z: number, c: T.Color) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
    const bands: [number, number, number, number, string][] = [[1, 0, 1.012, -0.32, "#f4f8ff"], [1.012, -0.32, 1, -0.62, "#dbe7f2"], [1, -0.62, 0.985, -1.35, "#1f6b45"], [0.985, -1.35, 0.9, -2.3, "#8a5a34"], [0.9, -2.3, 0.7, -3.9, "#6f4528"], [0.7, -3.9, 0.34, -5.6, "#54331f"], [0.34, -5.6, 0, -6.3, "#432817"]];
    const jag = (t: number, y: number) => (y > -1.3 ? 0 : 0.035 * Math.sin(t * 9 + y) + 0.03 * Math.sin(t * 17 + y * 3));
    const at = (t: number, k: number, y: number): [number, number, number] => {
      const r = rim(t, Math.max(0, k + (k > 0 ? jag(t, y) : 0)));
      return [r[0], y + (y < -1.4 ? 0.25 * Math.sin(t * 7) : 0), r[1]];
    };
    const top = new T.Color("#eef4fc");
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, p = rim(a, 1), q = rim(b, 1);
      v(0, 0, CZ, top);
      v(q[0], 0, q[1], top);
      v(p[0], 0, p[1], top);
      for (const [k1, y1, k2, y2, hex] of bands) {
        const c = new T.Color(hex), p1 = at(a, k1, y1), q1 = at(b, k1, y1), p2 = at(a, k2, y2), q2 = at(b, k2, y2);
        for (const w of [p1, q1, p2, q1, q2, p2]) v(w[0], w[1], w[2], c);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide }));
    m.receiveShadow = true;
    scene.add(m);
  }

  /* 바다(창 쪽만) · 배 · 등대 */
  {
    const zAt = (x: number) => {
      let best = 0;
      for (let i = 0; i <= 400; i++) {
        const p = rim((-Math.PI * i) / 400, 1);
        if (Math.abs(p[0] - x) < 0.35) best = Math.min(best, p[1]);
      }
      return best;
    };
    const pos: number[] = [], n = 40, x0 = -8.7 * K, x1 = 10.4 * K, zw = -5.4 * K;
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, za = zAt(a) + 0.12, zb = zAt(b) + 0.12;
      pos.push(a, 0.05, za, a, 0.05, zw, b, 0.05, zw, a, 0.05, za, b, 0.05, zw, b, 0.05, zb);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const w = new T.Mesh(g, new T.MeshStandardMaterial({ color: "#1f7fa8", roughness: 0.5, metalness: 0.1, emissive: "#0c4a6a", emissiveIntensity: 0.7, side: T.DoubleSide }));
    w.receiveShadow = true;
    scene.add(w);
    for (let i = 0; i < 13; i++) box(root, "#9fd6ea", (-7.6 + rnd() * 17) * K, 0.05, (-10.6 + rnd() * 4.2) * K, 0.6 + rnd() * 0.7, 0.03, 0.07);
    const boat = grp(5.4 * K, 0.1, -8.6 * K, 0.5);
    box(boat, "#d6453d", 0, 0, 0, 1.5, 0.35, 0.6);
    box(boat, "#6f4528", 0, 0.35, 0, 0.08, 1.6, 0.08);
    add(boat, "cone7", "#fff3da", 0.32, 1.15, 0, 0.5, 1.3, 0.05);
    const light = grp(-6.9 * K, 0.05, -9 * K);
    add(light, "cyl", "#cfdbe6", 0, 0.15, 0, 0.9, 0.3, 0.9);
    [0, 1, 2].forEach((i) => add(light, "cyl", i % 2 ? "#d6453d" : "#f7f3ea", 0, 0.75 + i * 0.8, 0, 0.46 - i * 0.05, 0.8, 0.46 - i * 0.05));
    add(light, "cyl", glow("#ffe7a3"), 0, 3, 0, 0.26, 0.4, 0.26);
    add(light, "cone", "#d6453d", 0, 3.42, 0, 0.42, 0.45, 0.42);
  }

  /* 바닥 */
  function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const g = c.getContext("2d");
    if (g) draw(g, w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const floor = (m: T.Material, x: number, z: number, w: number, d: number, y: number) => {
    const o = new T.Mesh(new T.PlaneGeometry(w * K, d * K), m);
    o.rotation.x = -Math.PI / 2;
    o.position.set(x * K, y, z * K);
    o.receiveShadow = true;
    scene.add(o);
  };
  const wood = canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = "#dcb98a";
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < 16; r++)
      for (let c = -1; c < 6; c++) {
        g.fillStyle = ["#e0be90", "#d6b181", "#dab788", "#e4c498"][Math.floor(rnd() * 4)];
        g.fillRect(c * 190 + (r % 2) * 95, r * 32, 188, 30);
      }
  });
  floor(new T.MeshStandardMaterial({ map: wood, roughness: 0.75 }), 0.85, 0.5, 19.5, 11.4, 0.07);
  const hatch = (a: string, b: string, rx: number, ry: number) => {
    const t = canvasTexture(128, 128, (g) => {
      g.fillStyle = a;
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = b;
      g.lineWidth = 14;
      for (let i = -128; i < 256; i += 64) { g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(rx, ry);
    return new T.MeshStandardMaterial({ map: t, roughness: 0.9 });
  };
  floor(hatch("#8ea0ad", "#7b8e9c", 3, 7), 13.55, -0.8, 5.9, 14, 0.07);
  floor(hatch("#c9ab80", "#b89668", 6, 1), -3.05, 5.25, 10.7, 1.75, 0.09);

  /* 벽과 창 */
  const W = "#f6ead2";
  const wall = (x: number, z: number, w: number, d: number, h: number) => {
    box(shell, W, x, 0.05, z, w, h, d);
    box(shell, "#7a4f30", x, 0.05, z, w + 0.04, 0.18, d + 0.04);
    box(shell, "#ffffff", x, h + 0.05, z, w + 0.08, 0.09, d + 0.08);
  };
  wall(-16.5, -0.8, 0.24, 14.2, 2.7);
  wall(-12.7, -7.8, 7.8, 0.24, 2.2);
  wall(-8.9, -6.5, 0.24, 2.6, 2.2);
  wall(10.6, -6.5, 0.24, 2.6, 2.2);
  wall(13.55, -7.8, 6.1, 0.24, 2.2);
  wall(16.5, -0.8, 0.24, 14.2, 1.2);
  wall(-5.45, 6.2, 22.1, 0.24, 0.42);
  wall(12.05, 6.2, 8.9, 0.24, 0.42);
  box(shell, W, 0.85, 0.05, -5.25, 19.5, 0.45, 0.24);
  for (let i = 0; i <= 8; i++) box(shell, W, -8.9 + i * 2.4375, 0.5, -5.25, 0.16, 1.9, 0.2);
  box(shell, W, 0.85, 2.35, -5.25, 19.7, 0.16, 0.28);
  {
    const glass = new T.MeshStandardMaterial({ color: "#a9dcf2", transparent: true, opacity: 0.3, roughness: 0.1, emissive: "#5fb3d6", emissiveIntensity: 0.25, depthWrite: false, side: T.DoubleSide });
    const o = new T.Mesh(new T.PlaneGeometry(19.4 * K, 1.85), glass);
    o.position.set(0.85 * K, 1.43, -5.25 * K);
    scene.add(o);
  }
  for (let i = 0; i < 4; i++) box(shell, "#aebcc6", 10.6, 0.05, -4.2 + i * 3, 0.12, 0.9, 2.2);

  /* 단상 */
  box(shell, "#a8683c", -12.72, 0.05, -0.8, 7.3, 0.4, 13.7);
  box(shell, "#c8824c", -12.72, 0.45, -0.8, 7.1, 0.05, 13.5);
  box(shell, "#a8683c", -8.75, 0.05, -1, 0.55, 0.2, 2.6);
  box(shell, "#b3352f", -12.4, 0.5, -1.2, 4.6, 0.03, 6.6);
  box(shell, "#1b2a36", -16.28, 0.75, -0.8, 0.14, 3.1, 7.6);
  box(root, "#8a5a34", -12.2, 0.5, 3.6, 0.7, 1, 0.9); // 단상 위 탁자
  box(root, "#c8824c", -12.2, 1.5, 3.6, 0.85, 0.08, 1.05);

  /* 발표 좌석 28개 */
  for (const [z0, rows] of [[-5, 4], [1.7, 3]])
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < 4; c++) {
        const x = -8.7 + c * 1.6, z = z0 + r * 1.15;
        box(root, "#c8483f", x, 0.42, z, 0.52, 0.1, 0.52);
        box(root, "#d95b50", x + 0.24, 0.5, z, 0.09, 0.52, 0.52);
        for (const a of [-0.2, 0.2]) for (const b of [-0.2, 0.2]) box(root, "#5b3a23", x + a, 0.07, z + b, 0.06, 0.36, 0.06);
      }

  /* 안내데스크 · 다과 · 접수대 · 업무 공간 */
  box(shell, "#93a4b0", -3.05, 0.07, 5.3, 9.6, 0.8, 0.6);
  box(shell, "#dbe5ec", -3.05, 0.87, 5.3, 9.8, 0.09, 0.8);
  {
    const g = grp(4.05 * K, 0.07, 5.3 * K);
    box(g, "#fff8ea", 0, 0, 0, 2.4, 0.75, 0.95);
    box(g, "#d6453d", 0, 0.62, 0, 2.5, 0.16, 1.05);
    box(g, "#fffdf6", 0, 0.78, 0, 2.5, 0.03, 1.05);
    for (let i = 0; i < 4; i++) add(g, "cyl", ["#2f8a55", "#d6453d"][i % 2], -0.95 + i * 0.26, 0.92, -0.2 + (i % 2) * 0.36, 0.09, 0.22, 0.09);
    add(g, "cyl", "#ffffff", 0.45, 0.83, 0, 0.42, 0.04, 0.42);
    for (let i = 0; i < 6; i++) add(g, "ball", "#c9853f", 0.45 + Math.cos(i) * 0.24, 0.89, Math.sin(i) * 0.24, 0.12, 0.06, 0.12);
    add(g, "cone", "#a8683c", 1, 0.98, 0, 0.2, 0.36, 0.2);
  }
  {
    const g = grp(8.85 * K, 0.07, 5.5 * K);
    box(g, "#8a5a34", 0, 0, 0, 2.2, 0.72, 0.7);
    box(g, "#fff3da", 0, 0.72, 0, 2.35, 0.08, 0.85);
    box(g, "#ffffff", -0.5, 0.8, 0.05, 0.45, 0.05, 0.32);
    box(g, "#d6453d", 0.55, 0.8, 0, 0.42, 0.26, 0.3);
  }
  for (const [px, pz] of [[12.4, -5.2], [14.8, -5.2], [12.4, 2.8], [14.8, 2.8]]) {
    const x = px * K, z = pz * K;
    box(root, "#c9d4dc", x, 0.07, z, 1.7, 0.7, 0.9);
    box(root, "#33475a", x, 0.8, z - 0.1, 0.75, 0.48, 0.06);
    box(root, "#6d8191", x, 0.07, z + 0.85, 0.5, 0.5, 0.5);
  }

  /* 관람 통로 · 출입구 */
  const way = glow("#ffc65c");
  for (let z = 5.6; z > -0.8; z -= 0.62) box(shell, way, 6.55, 0.08, z, 0.14, 0.03, 0.36);
  for (let x = 6.3; x > -0.4; x -= 0.62) box(shell, way, x, 0.08, -1.02, 0.36, 0.03, 0.14);
  add(root, "cone", way, -0.75 * K, 0.12, -1.02 * K, 0.32, 0.5, 0.05, Math.PI / 2, 0, Math.PI / 2);
  for (let i = 0; i < 6; i++) add(root, "cyl", "#b9c8d4", 6.55 * K + Math.sin(i * 2) * 0.18, 0.04, 6.9 * K + i * 0.62, 0.5, 0.08, 0.24);
  for (const s of [-1.2, 1.2]) box(root, "#a8683c", 6.55 * K + s, 0.05, 6.2 * K, 0.26, 2.7, 0.26);

  /* 표지판. 글꼴이 늦게 오면 redrawSigns 로 다시 그려요 */
  const redraws: ((font: string) => void)[] = [];
  const fit = (g: CanvasRenderingContext2D, f: string, s: string, x: number, y: number, max: number, px: number, weight = 700) => {
    do { g.font = `${weight} ${px}px ${f}`; px -= 2; } while (g.measureText(s).width > max && px > 12);
    g.fillText(s, x, y);
  };
  function sign(w: number, h: number, x: number, y: number, z: number, ry: number, draw: (g: CanvasRenderingContext2D, w: number, h: number, font: string) => void) {
    const map = canvasTexture(Math.round(w * 180), Math.round(h * 180), () => {});
    const c = map.image as HTMLCanvasElement;
    const paint = (f: string) => {
      const g = c.getContext("2d");
      if (!g) return;
      g.textAlign = "center";
      g.textBaseline = "middle";
      draw(g, c.width, c.height, f);
      map.needsUpdate = true;
    };
    paint(font);
    redraws.push(paint);
    const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false }));
    o.position.set(x, y, z);
    o.rotation.y = ry;
    scene.add(o);
  }
  box(root, "#2f6b48", 6.55 * K, 2.65, 6.2 * K, 3, 0.75, 0.2);
  sign(2.9, 0.66, 6.55 * K, 3.03, 6.2 * K + 0.11, 0, (g, w, h, f) => {
    g.fillStyle = "#2a6142";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff3da";
    fit(g, f, "PRE-SOMA", w / 2, h / 2, w * 0.86, 64);
  });
  sign(7.3 * K, 2.8, -16.2 * K, 2.3, -0.8 * K, Math.PI / 2, (g, w, h, f) => {
    const a = g.createLinearGradient(0, 0, 0, h);
    a.addColorStop(0, "#0f3b45");
    a.addColorStop(1, "#0b2234");
    g.fillStyle = a;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#f2b84b";
    fit(g, f, "PRE-SOMA", w / 2, h * 0.28, w * 0.6, 84);
    g.fillStyle = "#fff3da";
    fit(g, f, "1기 성과공유회", w / 2, h * 0.56, w * 0.84, 150);
    g.fillStyle = "#b9cbd8";
    fit(g, f, "2026.12.28 15:00", w / 2, h * 0.82, w * 0.6, 64, 400);
  });

  /* 부스 6곳과 누르는 상자 */
  const hits: T.Mesh[] = [];
  const hitMaterial = new T.MeshBasicMaterial({ visible: false });
  const hit = (place: PlaceId, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const o = new T.Mesh(G.box, hitMaterial);
    o.position.set(x, y + h / 2, z);
    o.scale.set(w, h, d);
    o.userData.place = place;
    o.updateMatrixWorld();
    hits.push(o);
  };
  for (const p of PLACES) {
    if (p.id === "mt") { hit(p.id, -15.2, 0.4, -1, 8, 0.3, 14); continue; }
    if (p.id === "st") { hit(p.id, p.x, 0, 6.6, 2.6, 1.4, 0.9); continue; }
    const g = grp(p.x, 0.07, p.z), c = p.color;
    box(g, c, 0, 0, 0, 2.75, 0.09, 2.1);
    box(g, "#fff3da", 0, 0.09, 0, 2.6, 0.02, 1.95);
    box(g, "#fff8ea", 0, 0.09, -0.15, 2.1, 0.72, 0.6);
    box(g, c, 0, 0.81, -0.15, 2.25, 0.09, 0.75);
    box(g, "#33475a", -0.55, 0.9, -0.22, 0.62, 0.04, 0.4);
    add(g, "box", glow("#bfeaff"), -0.55, 1.13, -0.42, 0.6, 0.4, 0.03, -0.2);
    for (const q of [-1, 1]) box(g, "#fff8ea", q * 1.25, 0.09, -0.88, 0.1, 2.1, 0.1);
    for (let i = 0; i < 8; i++) { // 줄무늬 차양
      const s = i % 2 ? "#fff8ea" : c, x = -1.225 + i * 0.35;
      add(g, "box", s, x, 2.2, -0.55, 0.35, 0.07, 0.95, 0.32);
      add(g, "ball", s, x, 2.04, -0.1, 0.175, 0.12, 0.05);
    }
    box(g, "#6f4528", 1.12, 0.09, 0.42, 0.1, 0.5, 0.1); // 우체통
    box(g, "#d6453d", 1.12, 0.55, 0.42, 0.36, 0.28, 0.5);
    add(g, "cyl", "#d6453d", 1.12, 0.83, 0.42, 0.18, 0.5, 0.18, Math.PI / 2);
    box(g, "#fff3da", 1.12, 0.7, 0.68, 0.22, 0.04, 0.02);
    box(g, "#f2b84b", 1.33, 0.78, 0.36, 0.03, 0.3, 0.08);
    box(g, "#6f4528", 0, 2.32, -0.78, 2.5, 0.86, 0.1);
    sign(2.38, 0.74, p.x, 2.82, p.z - 0.715, 0, (ctx, w, h, f) => {
      ctx.fillStyle = "#fff3da";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = c;
      if (!p.num) { // 번호 없는 후기 부스
        fit(ctx, f, p.name, w / 2, h / 2 + 3, w - 26, 72);
        return;
      }
      ctx.fillRect(0, 0, h, h);
      ctx.fillStyle = onColor(c);
      fit(ctx, f, String(p.num), h / 2, h / 2 + 4, h * 0.7, 96);
      ctx.fillStyle = INK;
      fit(ctx, f, p.name, h + (w - h) / 2, h / 2 + 3, w - h - 26, 60);
    });
    hit(p.id, p.x, 0, p.z - 0.3, 2.9, 3.2, 1.6);
  }

  /* 나무 · 가로등 · 눈더미 · 단상의 큰 트리 */
  for (const [x, z, s] of [[-18, 3.5, 1.1], [-17.7, -4.6, 1.3], [-15.4, 7.6, 1], [-13.6, 8.2, 1.35], [-9.2, 7.9, 0.9], [-3.4, 8.4, 1.2], [-1.9, 7.7, 0.8], [3.6, 7.9, 1], [9.6, 7.8, 1.15], [12.6, 8.2, 1.35], [15.6, 7.4, 0.95], [18, 2.6, 1.2], [17.9, -3.8, 1], [12.4, -9.2, 1], [14.6, -9, 1.3], [-11, -9.3, 1.2], [-13.8, -9, 0.95]]) {
    const g = grp(x * K, 0, z * K, rnd() * 3, s);
    add(g, "cyl", "#6f4528", 0, 0.2, 0, 0.12, 0.4, 0.12);
    ([[0.75, 0.9, 0.75, "#1d6b47"], [0.58, 0.8, 1.25, "#237a50"], [0.38, 0.7, 1.7, "#2b8a5b"]] as const)
      .forEach(([r, h, y, c], i) => add(g, "cone7", c, 0, y, 0, r, h, r, 0, i));
    add(g, "cone7", "#f4f8ff", 0, 1.94, 0, 0.17, 0.24, 0.17);
  }
  const light = (size: number, x: number, y: number, z: number) => {
    const s = halo(size, 0.8);
    s.position.set(x, y, z);
    scene.add(s);
  };
  for (const [px, pz] of [[4.7, 8], [8.3, 8], [-17.9, -0.6], [17.9, -0.8], [-6.4, 7.9], [13.9, 7.4]]) {
    const x = px * K, z = pz * K, g = grp(x, 0, z);
    add(g, "cyl", "#17222b", 0, 1.1, 0, 0.06, 2.2, 0.06);
    box(g, "#17222b", 0, 2.2, 0, 0.34, 0.06, 0.34);
    box(g, glow("#ffe3a0"), 0, 2.26, 0, 0.24, 0.3, 0.24);
    box(g, "#17222b", 0, 2.56, 0, 0.38, 0.1, 0.38);
    light(3.4, x, 2.4, z);
  }
  for (let i = 0; i < 34; i++) {
    const p = rim(rnd() * 6.283, 0.945);
    if (p[1] < -5 * K && p[0] > -9.6 * K && p[0] < 11 * K) continue; // 바다
    if (p[1] > 6 * K && Math.abs(p[0] - 6.55 * K) < 1.4) continue; // 진입로
    add(root, "ball", "#f7faff", p[0], 0, p[1], 0.6 + rnd() * 0.7, 0.2 + rnd() * 0.25, 0.5 + rnd() * 0.4);
  }
  const tree = christmasTree();
  tree.position.set(-14.7 * K, 0.5, 4.2 * K);
  tree.scale.setScalar(2.3);
  root.add(tree);
  light(5, -14.7 * K, 3, 4.2 * K);
  light(2, -14.7 * K, 4.5, 4.2 * K);

  /* 정적 메시 병합: 모양이 같은 재질끼리 한 번에 */
  root.updateMatrixWorld(true);
  const groups = new Map<string, { material: T.Material; parts: T.BufferGeometry[] }>();
  const replaced: T.Material[] = [];
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const m = o.material as T.MeshStandardMaterial;
    const key = [m.type, m.color.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.flatShading].join();
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { material: m, parts: [] }));
    else if (group.material !== m) replaced.push(m);
    const source = o.geometry as T.BufferGeometry;
    const part = source.index ? source.toNonIndexed() : source.clone();
    part.deleteAttribute("uv");
    part.applyMatrix4(o.matrixWorld);
    groups.get(key)!.parts.push(part);
  });
  const originals = new Set<T.BufferGeometry>();
  root.traverse((o) => { if (o instanceof T.Mesh) originals.add(o.geometry); });
  for (const { material, parts } of groups.values()) {
    const o = new T.Mesh(mergeGeometries(parts), material);
    o.castShadow = o.receiveShadow = !(material instanceof T.MeshBasicMaterial);
    scene.add(o);
    parts.forEach((p) => p.dispose());
  }
  // 합친 뒤 안 쓰는 원본을 버려요. G.box 는 누르는 상자가 계속 쓰지만 그리지 않아 GPU 에 올라가지 않아요
  originals.forEach((g) => g.dispose());
  replaced.forEach((m) => m.dispose());

  /* 빛: 편지 쓰기 무대(milo-stage)의 달빛 + 하늘/땅 반사 세기에 맞춰요 */
  scene.add(new T.HemisphereLight("#cfe3ff", "#4a3526", 1.5));
  const moon = new T.DirectionalLight("#e6eeff", 2.2);
  moon.position.set(-9, 26, 17);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 19, bottom: -19, near: 3, far: 70 });
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.03;
  scene.add(moon);
  for (const [x, y, z, i, d] of [[-12.5, 4.5, 0, 12, 13], [-4.5, 4.5, 0, 7, 12], [2.6, 4.2, -1, 12, 12], [7.6, 4.2, 1.5, 11, 12]]) {
    const l = new T.PointLight("#ffc27a", i, d * K, 1.4);
    l.position.set(x * K, y, z * K);
    scene.add(l);
  }

  /* 섬 둘레 꼬마전구 */
  const coast = Array.from({ length: 240 }, (_, i) => {
    const p = rim((i / 240) * Math.PI * 2, 0.985);
    return new T.Vector3(p[0], 0.12, p[1]);
  });
  const bulbs = coastBulbs([coast], 1.05, 10);
  scene.add(bulbs.points);

  return {
    hits,
    update: (seconds) => bulbs.update(seconds),
    redrawSigns: (f) => redraws.forEach((r) => r(f)),
    setBulbSize: (px) => { (bulbs.points.material as T.ShaderMaterial).uniforms.size.value = px; },
  };
}
