import * as T from "three";
import { christmasTree } from "@/seasons/christmas/xmas-tree";
import { halo } from "./night-lights";
import type { DecorId } from "./milestones";

/**
 * 마일스톤 장식 모형 (#124). 섬(island.ts)이 정한 자리에 세워요. 요정 키는 .36 이에요.
 * - cabin: 산타 오두막(통나무 벽 · 눈 지붕 · 굴뚝 연기 · 따뜻한 창)
 * - train: 하늘 편지 기차(기관차 + 봉투 칸)
 * - aurora: 섬 뒤 밤하늘 오로라 띠
 * 모두 update(초)로 움직여요. setAlpha 로 반투명 미리 보기를 해요
 */
const mat = (color: number, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });

/** 연기 · 증기 한 줄: 부드러운 흰 동그라미가 올라가며 커지고 흐려져요 */
let puffTex: T.CanvasTexture | null = null;
function smoke(count: number, rise: number, size: number) {
  if (!puffTex) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,.9)"); r.addColorStop(0.5, "rgba(240,244,250,.5)"); r.addColorStop(1, "rgba(240,244,250,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    puffTex = new T.CanvasTexture(c); puffTex.colorSpace = T.SRGBColorSpace;
  }
  const g = new T.Group();
  const puffs = Array.from({ length: count }, () => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData.base = 0.85;
    g.add(s);
    return s;
  });
  const update = (t: number) => puffs.forEach((p, i) => {
    const k = (t * 0.35 + i / count) % 1;
    p.position.set(Math.sin(k * 4 + i) * 0.04 + k * 0.08, k * rise, 0);
    p.scale.setScalar(size * (0.5 + k * 1.4));
    p.material.opacity = Math.sin(k * Math.PI) * 0.85 * (g.userData.alpha ?? 1);
  });
  return { group: g, update };
}

export function cabin() {
  const g = new T.Group();
  const log = mat(0x8a5a3b), dark = mat(0x5e3b25), snow = mat(0xf6f8fb, { roughness: 0.6 }), brick = mat(0x9b4a3c);
  const W = 0.56, D = 0.42, H = 0.32;
  const walls = new T.Mesh(new T.BoxGeometry(W, H, D), log); walls.position.y = H / 2; g.add(walls);
  // 통나무 결: 앞 · 옆으로 가로 통나무
  for (let i = 0; i < 4; i++) {
    const y = 0.04 + i * 0.08;
    const front = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, W + 0.04, 8).rotateZ(Math.PI / 2), log); front.position.set(0, y, D / 2); g.add(front);
    const side = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, D + 0.04, 8).rotateX(Math.PI / 2), log);
    side.position.set(W / 2, y, 0); g.add(side, side.clone().translateX(-W));
  }
  // 박공 지붕(눈) + 아래 빨간 처마
  const roofGeo = new T.BoxGeometry(W * 0.62, 0.05, D + 0.16);
  for (const s of [-1, 1]) {
    const eave = new T.Mesh(roofGeo, mat(0x8e2f2a)); eave.rotation.z = s * -0.72; eave.position.set(s * W * 0.22, H + 0.12, 0);
    const cap = new T.Mesh(new T.BoxGeometry(W * 0.64, 0.05, D + 0.18), snow); cap.rotation.z = s * -0.72; cap.position.set(s * W * 0.23, H + 0.16, 0);
    g.add(eave, cap);
  }
  const gable = new T.Mesh(new T.CylinderGeometry(0, W * 0.5, 0.22, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.01), log);
  gable.position.set(0, H + 0.11, D / 2 + 0.001); g.add(gable, gable.clone().translateZ(-D - 0.002));
  // 굴뚝
  const chimney = new T.Mesh(new T.BoxGeometry(0.08, 0.2, 0.08), brick); chimney.position.set(W * 0.24, H + 0.24, -0.06); g.add(chimney);
  const chimneyCap = new T.Mesh(new T.BoxGeometry(0.1, 0.03, 0.1), snow); chimneyCap.position.set(W * 0.24, H + 0.35, -0.06); g.add(chimneyCap);
  // 문 · 리스 · 창
  const door = new T.Mesh(new T.BoxGeometry(0.12, 0.2, 0.02), dark); door.position.set(-0.08, 0.1, D / 2 + 0.035); g.add(door);
  const wreath = new T.Mesh(new T.TorusGeometry(0.035, 0.012, 8, 16), mat(0x2f7a45)); wreath.position.set(-0.08, 0.16, D / 2 + 0.05); g.add(wreath);
  const bow = new T.Mesh(new T.SphereGeometry(0.012, 8, 6), mat(0xd23f3a)); bow.position.set(-0.08, 0.13, D / 2 + 0.055); g.add(bow);
  const glass = new T.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb347, emissiveIntensity: 1.4 });
  const win = new T.Mesh(new T.BoxGeometry(0.1, 0.09, 0.02), glass); win.position.set(0.14, 0.17, D / 2 + 0.035); g.add(win);
  const frame = new T.Mesh(new T.BoxGeometry(0.012, 0.09, 0.025), dark); frame.position.copy(win.position); g.add(frame);
  const sideWin = win.clone(); sideWin.rotation.y = Math.PI / 2; sideWin.position.set(W / 2 + 0.035, 0.17, 0); g.add(sideWin);
  const glow = halo(0.6, 0.55); glow.position.set(0.05, 0.16, D / 2 + 0.12); g.add(glow);
  // 문 앞 눈 더미 · 장작
  const drift = new T.Mesh(new T.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow); drift.scale.set(1.4, 0.35, 1); drift.position.set(0.22, 0, D / 2 + 0.06); g.add(drift);
  g.traverse((o) => { o.castShadow = true; });
  const puff = smoke(7, 0.7, 0.16); puff.group.position.set(W * 0.24, H + 0.38, -0.06); g.add(puff.group);
  g.userData.update = (t: number) => { puff.group.userData.alpha = g.userData.alpha ?? 1; puff.update(t); glass.emissiveIntensity = 1.2 + 0.25 * Math.sin(t * 2.3); };
  return g;
}

/** 편지 기차: 빨간 기관차 + 편지 봉투 칸 셋. 앞이 +x */
export function train() {
  const g = new T.Group();
  const red = mat(0xd23f3a, { roughness: 0.45 }), green = mat(0x2f6b47), black = mat(0x22252b, { roughness: 0.5 }), gold = mat(0xf2c063, { metalness: 0.5, roughness: 0.35 });
  const wheelGeo = new T.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateX(Math.PI / 2);
  const wheels = (parent: T.Group, xs: number[]) => { for (const x of xs) for (const z of [-0.09, 0.09]) { const w = new T.Mesh(wheelGeo, black); w.position.set(x, 0.05, z); parent.add(w); } };
  const loco = new T.Group();
  const boiler = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.3, 14).rotateZ(Math.PI / 2), red); boiler.position.set(0.06, 0.15, 0); loco.add(boiler);
  const band = new T.Mesh(new T.CylinderGeometry(0.083, 0.083, 0.02, 14).rotateZ(Math.PI / 2), gold); band.position.set(0.1, 0.15, 0); loco.add(band);
  const cab = new T.Mesh(new T.BoxGeometry(0.15, 0.2, 0.2), green); cab.position.set(-0.14, 0.19, 0); loco.add(cab);
  const cabRoof = new T.Mesh(new T.BoxGeometry(0.19, 0.03, 0.24), black); cabRoof.position.set(-0.14, 0.305, 0); loco.add(cabRoof);
  const stack = new T.Mesh(new T.CylinderGeometry(0.035, 0.025, 0.1, 10), black); stack.position.set(0.16, 0.27, 0); loco.add(stack);
  const nose = new T.Mesh(new T.ConeGeometry(0.07, 0.08, 4).rotateZ(-Math.PI / 2), gold); nose.position.set(0.25, 0.08, 0); loco.add(nose);
  const lamp = new T.Mesh(new T.SphereGeometry(0.03, 10, 8), new T.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffd36b, emissiveIntensity: 2 }));
  lamp.position.set(0.22, 0.17, 0); loco.add(lamp);
  const beam = halo(0.4, 0.8); beam.position.set(0.26, 0.17, 0); loco.add(beam);
  wheels(loco, [-0.14, 0, 0.14]);
  const steam = smoke(6, 0.45, 0.12); steam.group.position.set(0.16, 0.33, 0); loco.add(steam.group);
  g.add(loco);
  const cars: T.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const car = new T.Group();
    const body = new T.Mesh(new T.BoxGeometry(0.28, 0.14, 0.2), mat(0xfff4e2, { roughness: 0.6 })); body.position.y = 0.15; car.add(body);
    const trim = new T.Mesh(new T.BoxGeometry(0.29, 0.025, 0.21), i % 2 ? green : red); trim.position.y = 0.085; car.add(trim);
    const flap = new T.Mesh(new T.CylinderGeometry(0, 0.1, 0.06, 3).rotateX(-Math.PI / 2).rotateZ(Math.PI).scale(1.3, 1, 0.2), mat(0xf0dcb8)); flap.position.set(0, 0.19, 0.101); car.add(flap);
    const seal = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.01, 12).rotateX(Math.PI / 2), mat(0xc8322f)); seal.position.set(0, 0.16, 0.106); car.add(seal);
    wheels(car, [-0.08, 0.08]);
    g.add(car); cars.push(car);
  }
  g.traverse((o) => { o.castShadow = false; });
  g.userData.cars = cars; g.userData.loco = loco;
  g.userData.update = (t: number) => { steam.group.userData.alpha = g.userData.alpha ?? 1; steam.update(t * 1.6); };
  return g;
}

/** 하늘 궤도: 기차가 도는 닫힌 길(섬 뒤 하늘, 요정 위로 지나가지 않아요) + 점선 레일 */
export function skyTrain(center: T.Vector3, rx: number, rz: number) {
  const g = new T.Group();
  const curve = new T.EllipseCurve(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
  const rail = new T.Points(
    new T.BufferGeometry().setFromPoints(curve.getSpacedPoints(160).map((p) => new T.Vector3(center.x + p.x, center.y, center.z + p.y))),
    new T.PointsMaterial({ color: 0xffd27a, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false, blending: T.AdditiveBlending }),
  );
  rail.userData.base = 0.7;
  g.add(rail);
  const t0 = train(); t0.scale.setScalar(1.1); g.add(t0);
  const cars = t0.userData.cars as T.Group[], loco = t0.userData.loco as T.Group;
  const at = (u: number) => { const p = curve.getPointAt(((u % 1) + 1) % 1); return new T.Vector3(center.x + p.x, center.y, center.z + p.y); };
  g.userData.update = (t: number) => {
    const u = t * 0.018;
    const place = (o: T.Object3D, back: number) => {
      const p = at(u - back), q = at(u - back + 0.002);
      o.position.copy(p).sub(t0.position).divideScalar(1.1);
      o.rotation.y = Math.atan2(-(q.z - p.z), q.x - p.x);
    };
    t0.position.set(0, 0, 0);
    place(loco, 0);
    cars.forEach((c, i) => place(c, 0.028 * (i + 1)));
    t0.userData.alpha = g.userData.alpha; (t0.userData.update as (t: number) => void)(t);
  };
  return g;
}

/** 오로라: 섬 뒤 하늘에 세운 띠 셋. 물결치며 초록 → 보라로 번져요 */
export function aurora(center: T.Vector3, width: number) {
  const g = new T.Group();
  const shaders: T.ShaderMaterial[] = [];
  [[0, 0, 1], [-1.2, 0.5, 0.8], [1.4, -0.3, 0.7]].forEach(([dx, dz, s], i) => {
    const geo = new T.PlaneGeometry(width * s, 3.2, 96, 1);
    const m = new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, alpha: { value: 1 }, seed: { value: i * 1.7 } },
      vertexShader: `uniform float time;uniform float seed;varying vec2 vUv;
        void main(){vUv=uv;vec3 p=position;p.z+=sin(p.x*.55+time*.4+seed)*.9+sin(p.x*1.3-time*.25)*.35;p.y+=sin(p.x*.8+time*.3+seed)*.25;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float time;uniform float alpha;uniform float seed;varying vec2 vUv;
        void main(){float rays=.55+.45*sin(vUv.x*60.+time*.8+seed*3.)*sin(vUv.x*23.-time*.5);
        float fade=smoothstep(0.,.25,vUv.y)*smoothstep(1.,.45,vUv.y)*smoothstep(0.,.12,vUv.x)*smoothstep(1.,.88,vUv.x);
        vec3 c=mix(vec3(.25,1.,.62),vec3(.62,.38,1.),smoothstep(.35,.95,vUv.y));
        gl_FragColor=vec4(c*rays,fade*rays*.55*alpha);}`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    });
    shaders.push(m);
    const ribbon = new T.Mesh(geo, m);
    ribbon.position.set(center.x + dx, center.y + 1.6 + i * 0.25, center.z + dz);
    ribbon.rotation.x = -0.25;
    g.add(ribbon);
  });
  g.userData.update = (t: number) => shaders.forEach((m) => { m.uniforms.time.value = t; m.uniforms.alpha.value = g.userData.alpha ?? 1; });
  return g;
}

/**
 * 반투명 미리 보기: a(0~1)만큼 흐리게. 표준 재질은 투명도로, 셰이더는 alpha 값으로.
 * 원래 투명도는 처음 한 번 기억해 둬요(빛 무리처럼 원래 흐린 것)
 */
export function setAlpha(root: T.Object3D, a: number) {
  root.userData.alpha = a;
  root.traverse((o) => {
    o.userData.alpha = a;
    const m = (o as T.Mesh).material as T.Material | T.Material[] | undefined;
    if (!m) return;
    for (const one of Array.isArray(m) ? m : [m]) {
      if (one instanceof T.ShaderMaterial) { if (one.uniforms.alpha) one.uniforms.alpha.value = a; continue; }
      if (one.userData.base === undefined) one.userData.base = { opacity: one.opacity, transparent: one.transparent, depthWrite: one.depthWrite };
      const base = one.userData.base as { opacity: number; transparent: boolean; depthWrite: boolean };
      one.opacity = base.opacity * a;
      const transparent = base.transparent || a < 1;
      // 불투명으로 처음 그린 재질은 셰이더가 알파를 1로 고정해 둬서(OPAQUE), 투명 여부가 바뀌면 다시 만들어요
      if (one.transparent !== transparent) { one.transparent = transparent; one.needsUpdate = true; }
      one.depthWrite = base.depthWrite && a >= 1;
    }
  });
}

/** 장식 목록 그림(64px)용 작은 모형. 높이 1 안팎, 바닥 y=0 */
export function decorIcon(id: DecorId): T.Object3D {
  const fit = (o: T.Object3D, size = 1) => {
    const box = new T.Box3().setFromObject(o), s = box.getSize(new T.Vector3());
    const k = size / Math.max(s.x, s.y, s.z);
    o.scale.multiplyScalar(k);
    const b2 = new T.Box3().setFromObject(o), c = b2.getCenter(new T.Vector3());
    o.position.set(-c.x, -b2.min.y, -c.z);
    const wrap = new T.Group(); wrap.add(o);
    return wrap;
  };
  if (id === "tree") return fit(christmasTree(), 1);
  if (id === "cabin") { const c = cabin(); c.rotation.y = -0.5; return fit(c, 1.05); }
  if (id === "train") { const t = train(); (t.userData.cars as T.Group[]).forEach((c, i) => c.position.x = -0.32 * (i + 1)); t.rotation.y = -0.5; return fit(t, 1.25); }
  if (id === "bulbs") {
    const g = new T.Group();
    const colors = [0xffd27a, 0xff5a4c, 0x6dff9a, 0xffd27a, 0xff5a4c, 0x6dff9a, 0xffd27a];
    const wire = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([-0.5, -0.25, 0, 0.25, 0.5].map((x) => new T.Vector3(x, 0.55 - Math.cos(x * 3) * 0.2, 0))), 24, 0.008, 6), mat(0x2b3a2f));
    g.add(wire);
    colors.forEach((c, i) => {
      const x = -0.45 + i * 0.15, y = 0.55 - Math.cos(x * 3) * 0.2 - 0.05;
      const b = new T.Mesh(new T.SphereGeometry(0.05, 12, 8), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2 }));
      b.scale.set(1, 1.3, 1); b.position.set(x, y, 0); g.add(b);
    });
    return fit(g, 1);
  }
  // 오로라: 작은 물결 띠
  const geo = new T.PlaneGeometry(1.2, 0.8, 32, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5) * 0.12);
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; colors.push(top ? 0.62 : 0.25, top ? 0.38 : 1, top ? 1 : 0.62); }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 0.9 }));
  m.position.y = 0.5;
  const g = new T.Group(); g.add(m);
  return g;
}
