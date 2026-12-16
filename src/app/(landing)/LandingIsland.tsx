"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createIsland } from "@/entities/christmas-map/island";
import { coastBulbs, halo } from "@/entities/christmas-map/night-lights";
import { MILO_HEIGHT, buildMilo, disposeMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";
import styles from "./Landing.module.css";

/**
 * A01 첫 화면 섬: 3D 마일섬(지도와 같은 섬)을 옆으로 눕혀 트리 둘레를 보여 주고, 마일로 다섯이 그 위를 제멋대로 돌아다녀요.
 * - 마일로마다 성격이 달라요: 루돌프는 뛰어다니고, 눈사람은 미끄러지듯 천천히, 나머지는 걷다 서서 콩콩 뛰거나 한 바퀴 돌거나 이쪽을 봐요
 * - 움직임 줄이기면 멈추지 않고 천천히 걷기만 해요(뛰기 · 돌기 · 흔들기 · 섬 떠오르기 없음). WebGL 을 못 쓰면 아무것도 안 그려요(글자 · 버튼은 그대로)
 */
const HOME = "30170"; // 섬 가운데쯤(대전 서구). 첫 화면이라 실제 사용자 지역은 아니에요
const TURN = Math.PI * 0.4; // 섬을 가로로 눕혀 보이게
const TALL = 1.08; // 마일로 키(섬 단위)
const ROAM = 2.5; // 섬 가운데에서 이만큼 안에서만 돌아다녀요
const TREE_GAP = 0.85; // 트리에 부딪히지 않게(트리 둘레 반지름)
/** 트리 자리 후보: 섬 오른쪽 위(화면 안쪽). 마일로가 노는 가운데를 비워 둬요. 첫 번째로 땅이 있는 곳에 세워요 */
const TREE_SPOTS: [number, number][] = [[1.7, -1.1], [1.5, -0.9], [1.9, -0.7], [1.3, -1.2], [1.2, -0.6]];
const SEEN_H = 5.6; // 섬(트리 · 기찻길 포함)이 잘리지 않으려면 세로로 보여야 하는 높이(섬 단위). 값은 눈으로 맞춘 것
const VIEW = 7.4; // 화면 가로에 보이는 섬 폭

type Kind = { outfit: MiloOutfit; speed: number; waddle: number; slide?: boolean; tricks: Trick[] };
type Trick = "hop" | "spin" | "look" | "wiggle";
const CAST: Kind[] = [
  { outfit: "santa", speed: 0.55, waddle: 1, tricks: ["hop", "look", "wiggle"] },
  { outfit: "elf", speed: 0.75, waddle: 1.2, tricks: ["hop", "spin", "hop"] },
  { outfit: "snowman", speed: 0.32, waddle: 0, slide: true, tricks: ["look", "wiggle"] },
  { outfit: "reindeer", speed: 1.25, waddle: 0.6, tricks: ["hop", "spin"] },
  { outfit: "bungeo", speed: 0.6, waddle: 1.4, tricks: ["wiggle", "spin", "look"] },
];

type Walker = {
  kind: Kind; body: THREE.Group; x: number; z: number; face: number;
  tx: number; tz: number; mode: "walk" | "rest" | Trick; until: number; phase: number;
};

export function LandingIsland() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let r: THREE.WebGLRenderer;
    try {
      r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      canvas.hidden = true;
      return;
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene(), all = new THREE.Group();
    scene.add(all);
    const island = createIsland(HOME, []);
    island.group.rotation.y = TURN;
    all.add(island.group);
    island.animate(0);
    island.group.updateMatrixWorld(true);
    const tree = island.group.children.find((c) => c.userData.home);
    const at = tree ? tree.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
    if (tree) tree.visible = false; // 지도의 집 트리 대신 첫 화면용 크리스마스 트리(christmasTree)를 오른쪽 위에 세워요

    // 땅 높이: 트리 둘레를 한 번만 재 두고(격자) 사이는 이어 붙여요. 섬 밖(바다)은 갈 수 없는 칸이에요
    const N = 33, step = (ROAM * 2) / (N - 1), ground = new Float32Array(N * N).fill(NaN);
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    const land = island.group.children.filter((c) => !c.userData.home);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = -ROAM + i * step, z = -ROAM + j * step;
      ray.set(new THREE.Vector3(at.x + x, 9, at.z + z), down);
      const hit = ray.intersectObjects(land, true)[0];
      if (hit && hit.point.y > at.y - 0.4) ground[i * N + j] = hit.point.y;
    }
    const height = (x: number, z: number) => {
      const fi = (x + ROAM) / step, fj = (z + ROAM) / step;
      const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
      const u = fi - i, v = fj - j, g = (a: number, b: number) => ground[(i + a) * N + j + b];
      const h = (1 - u) * (1 - v) * g(0, 0) + u * (1 - v) * g(1, 0) + (1 - u) * v * g(0, 1) + u * v * g(1, 1);
      return Number.isNaN(h) ? at.y : h;
    };
    const onLand = (x: number, z: number) => {
      const i = Math.round((x + ROAM) / step), j = Math.round((z + ROAM) / step);
      return i >= 0 && j >= 0 && i < N && j < N && !Number.isNaN(ground[i * N + j]);
    };
    const [treeX, treeZ] = TREE_SPOTS.find(([x, z]) => onLand(x, z)) ?? [0, 0];
    const xmas = christmasTree();
    xmas.position.set(at.x + treeX, height(treeX, treeZ), at.z + treeZ);
    all.add(xmas);
    const walkable = (x: number, z: number) =>
      Math.hypot(x, z) <= ROAM && Math.hypot(x - treeX, z - treeZ) >= TREE_GAP && onLand(x, z);

    const walkers: Walker[] = [];
    const pick = (w: Walker | null) => { // 다른 마일로가 가려는 곳과 떨어진 아무 자리
      for (let k = 0; k < 40; k++) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * ROAM;
        const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8;
        if (!walkable(x, z)) continue;
        if (z < -0.8 && Math.random() < 0.6) continue; // 화면 안쪽 끝보다 앞쪽을 더 자주 골라요
        if (walkers.some((o) => o !== w && Math.hypot(o.tx - x, o.tz - z) < 0.9)) continue;
        return [x, z] as const;
      }
      return w ? ([w.x, w.z] as const) : ([1.2, 0.6] as const);
    };
    for (const kind of CAST) {
      const body = buildMilo(kind.outfit);
      body.scale.setScalar(TALL / MILO_HEIGHT);
      body.traverse((c) => { c.castShadow = true; });
      all.add(body);
      const [x, z] = pick(null);
      const w: Walker = { kind, body, x, z, face: Math.random() * Math.PI * 2, tx: x, tz: z, mode: "rest", until: Math.random() * 2, phase: Math.random() * 10 };
      walkers.push(w);
    }

    const moon = new THREE.DirectionalLight(0xc9d8f2, 1.9);
    moon.position.set(-4, 7, 4);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.normalBias = 0.015;
    Object.assign(moon.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
    const front = new THREE.DirectionalLight(0xffd9b0, 0.9);
    front.position.set(2, 3, 8);
    const lamp = new THREE.PointLight(0xffa238, 5, 4, 1.4); // 트리 불빛
    lamp.position.set(xmas.position.x, xmas.position.y + 1, xmas.position.z + 0.7);
    scene.add(moon, front, new THREE.HemisphereLight(0x9db8e0, 0xb8742e, 0.9));
    all.add(lamp);
    // 밤 불빛(지도와 같아요): 해안 꼬마전구 줄 + 트리 별 · 둘레 빛 무리
    const bulbs = coastBulbs(island.coastlines, 0.1, 20);
    island.group.add(bulbs.points);
    const star = halo(1.1), glow = halo(2.6, 0.5);
    star.position.set(xmas.position.x, xmas.position.y + 1.66, xmas.position.z);
    glow.position.set(xmas.position.x, xmas.position.y + 0.6, xmas.position.z);
    all.add(star, glow);

    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
    const look = new THREE.Vector3(at.x - 0.2, 0.35, at.z + 0.1);
    cam.position.copy(look).add(new THREE.Vector3(0, 6.5, 10));
    cam.lookAt(look);
    const fit = () => {
      const { clientWidth: W, clientHeight: H } = canvas;
      if (!W || !H) return;
      r.setSize(W, H, false);
      const s = Math.max(VIEW / Math.min(W, 430), SEEN_H / H); // 가로 기준이되, 세로가 낮으면 섬이 잘리지 않게 더 멀리
      Object.assign(cam, { left: (-W / 2) * s, right: (W / 2) * s, top: (H / 2) * s, bottom: (-H / 2) * s });
      cam.updateProjectionMatrix();
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(canvas);

    const place = (w: Walker, lift = 0, tilt = 0, sway = 0) => {
      w.body.position.set(at.x + w.x, height(w.x, w.z) + lift, at.z + w.z);
      w.body.rotation.set(tilt, w.face, sway, "YXZ");
    };
    const turnTo = (w: Walker, target: number, dt: number) => {
      const d = Math.atan2(Math.sin(target - w.face), Math.cos(target - w.face));
      w.face += d * Math.min(1, dt * 6);
    };
    const toCamera = Math.atan2(cam.position.x - at.x, cam.position.z - at.z);

    let last = 0;
    const frame = (ms: number) => {
      const t = ms / 1000, dt = Math.min(0.05, t - last);
      last = t;
      island.animate(t);
      xmas.userData.twinkle?.(calm ? 0 : t);
      bulbs.update(calm ? t * 0.4 : t);
      star.scale.setScalar(1.1 * (1 + 0.07 * Math.sin(t * 2.2)));
      all.position.y = calm ? 0 : 0.05 * Math.sin(t / 1.1);
      for (const w of walkers) {
        const { kind } = w, p = t + w.phase;
        if (w.mode === "walk") {
          const dx = w.tx - w.x, dz = w.tz - w.z, left = Math.hypot(dx, dz);
          const bump = walkers.some((o) => o !== w && Math.hypot(o.x - w.x, o.z - w.z) < 0.42 && (o.x - w.x) * dx + (o.z - w.z) * dz > 0);
          if (bump) [w.tx, w.tz] = pick(w); // 앞에 다른 마일로가 있으면 비켜서 다른 데로 가요
          else if (left < 0.05) {
            w.mode = calm ? "rest" : Math.random() < 0.6 ? kind.tricks[Math.floor(Math.random() * kind.tricks.length)] : Math.random() < 0.5 ? "look" : "rest";
            w.until = t + (w.mode === "rest" ? 0.6 + Math.random() * 2.2 : 1.4);
          } else {
            const go = Math.min(left, kind.speed * (calm ? 0.5 : 1) * dt);
            const nx = w.x + (dx / left) * go, nz = w.z + (dz / left) * go;
            if (Math.hypot(nx - treeX, nz - treeZ) < TREE_GAP * 0.8) [w.tx, w.tz] = pick(w); // 트리를 뚫고 가지 않게 다른 데로
            else { w.x = nx; w.z = nz; }
            turnTo(w, Math.atan2(dx, dz), dt);
          }
          const gait = p * (kind.speed * 11 + 4);
          if (calm) { place(w); continue; }
          place(w, kind.slide ? 0 : Math.abs(Math.sin(gait)) * 0.05 * (kind.outfit === "reindeer" ? 2.2 : 1), kind.slide ? 0.08 : 0.05, Math.sin(gait) * 0.09 * kind.waddle);
          continue;
        }
        const k = 1 - (w.until - t) / 1.4; // 재주 진행(0 → 1)
        if (w.mode === "hop") place(w, Math.abs(Math.sin(k * Math.PI * 3)) * 0.22 * (1 - k * 0.3));
        else if (w.mode === "spin") { w.face += dt * Math.PI * 2 / 1.4; place(w, Math.sin(k * Math.PI) * 0.1); }
        else if (w.mode === "look") { turnTo(w, toCamera, dt); place(w, 0, -0.05, Math.sin(p * 3) * 0.06); }
        else if (w.mode === "wiggle") place(w, 0, 0, Math.sin(k * Math.PI * 6) * 0.16);
        else place(w, 0, 0, calm ? 0 : Math.sin(p * 1.7) * 0.03); // 쉬면서 살짝 흔들
        if (t >= w.until) {
          [w.tx, w.tz] = pick(w);
          w.mode = "walk";
        }
      }
      r.render(scene, cam);
    };
    r.setAnimationLoop(frame);
    // 그래픽 연결이 끊겼다 다시 붙으면(화면 크기 변경 · 앱 전환 등) three 가 그리기를 멈춘 채로 둬서 다시 시작해요
    const restart = () => r.setAnimationLoop(frame);
    canvas.addEventListener("webglcontextrestored", restart);

    return () => {
      watch.disconnect();
      canvas.removeEventListener("webglcontextrestored", restart);
      r.setAnimationLoop(null);
      walkers.forEach((w) => disposeMilo(w.body));
      island.group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((x) => x.dispose());
      });
      r.dispose();
    };
  }, []);
  return (
    <div className={styles.island} aria-hidden>
      <canvas ref={ref} />
    </div>
  );
}

/** 첫 화면 크리스마스 트리: 세 층 초록 원뿔 + 금별 + 빨강 · 금 · 은 장식볼 + 반짝이는 전구. 키 약 1.75(마일로의 1.6배) */
function christmasTree() {
  const g = new THREE.Group();
  const leaf = new THREE.MeshStandardMaterial({ color: 0x1f6b3a, roughness: 0.75, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 10), new THREE.MeshStandardMaterial({ color: 0x6b4228, roughness: 0.9 }));
  trunk.position.y = 0.13;
  g.add(trunk);
  const tiers: [number, number, number][] = [[0.66, 0.62, 0.52], [0.5, 0.54, 0.95], [0.34, 0.46, 1.33]]; // 반지름 · 높이 · 가운데 높이
  for (const [rad, h, y] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 14, 1), leaf);
    cone.position.y = y;
    g.add(cone);
  }
  // 금별(납작한 오각별)
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.07 : 0.17;
    if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const top = new THREE.Mesh(
    new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).center(),
    new THREE.MeshStandardMaterial({ color: 0xf6c443, emissive: 0xf0a020, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.35 }),
  );
  top.position.y = 1.66;
  g.add(top);
  // 장식볼 · 전구: 층마다 원뿔 겉면에 고르게
  const ball = new THREE.SphereGeometry(1, 12, 8), bulbs: THREE.MeshStandardMaterial[] = [];
  const COLORS = [0xd23a32, 0xf2c14e, 0xd9dde4, 0xd23a32];
  let n = 0;
  tiers.forEach(([rad, h, y], k) => {
    const count = [9, 7, 5][k];
    for (let i = 0; i < count; i++, n++) {
      const f = 0.18 + ((i * 0.37) % 0.55), a = i * 2.39 + k, r = rad * (1 - f) + 0.02;
      const bulb = n % 3 === 0;
      const mat = bulb
        ? new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc860, emissiveIntensity: 1.2 })
        : new THREE.MeshStandardMaterial({ color: COLORS[n % COLORS.length], metalness: 0.45, roughness: 0.3 });
      if (bulb) bulbs.push(mat);
      const m = new THREE.Mesh(ball, mat);
      m.scale.setScalar(bulb ? 0.035 : 0.05);
      m.position.set(Math.cos(a) * r, y - h / 2 + f * h, Math.sin(a) * r);
      g.add(m);
    }
  });
  g.traverse((c) => { c.castShadow = true; });
  g.userData.twinkle = (t: number) => bulbs.forEach((m, i) => { m.emissiveIntensity = 0.7 + 0.6 * (0.5 + 0.5 * Math.sin(t * 3 + i * 1.7)); });
  return g;
}
