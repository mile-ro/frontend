"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createIsland } from "@/entities/christmas-map/island";
import { coastBulbs, halo } from "@/entities/christmas-map/night-lights";
import { MILO_HEIGHT, buildMilo, disposeMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";
import { christmasTree } from "@/seasons/christmas/xmas-tree";
import styles from "./Landing.module.css";

/**
 * A01 첫 화면 섬: 3D 마일섬(지도와 같은 섬)을 옆으로 눕혀 트리 둘레를 보여 주고, 마일로 다섯이 그 위를 제멋대로 돌아다녀요.
 * - 마일로마다 성격이 달라요: 눈사람은 미끄러지듯 천천히, 나머지는 천천히 걷다 서서 콩콩 뛰거나 흔들거나 이쪽을 봐요
 * - 덜 부산하게: 한 번에 STEP 안쪽만 걷고 2.5~5.5초 쉬어요. 서로 GAP 이상 떨어져 서고, 가는 길이 다른 마일로 곁을 지나면 그 길은 고르지 않아요(앞을 막으면 멈춰 섰다 다른 데로)
 * - 움직임 줄이기면 멈추지 않고 천천히 걷기만 해요(뛰기 · 돌기 · 흔들기 · 섬 떠오르기 없음). WebGL 을 못 쓰면 아무것도 안 그려요(글자 · 버튼은 그대로)
 */
const HOME = "30170"; // 섬 가운데쯤(대전 서구). 첫 화면이라 실제 사용자 지역은 아니에요
const TURN = Math.PI * 0.4; // 섬을 가로로 눕혀 보이게
const TALL = 0.94; // 마일로 키(섬 단위)
const GAP = 0.8; // 마일로끼리 이만큼은 떨어져 있어요(몸통 폭 + 여유). 걷는 길도 이 안으로 지나가지 않아요
const STEP = 1.3; // 한 번에 걸어가는 거리 최대(멀리 가로지르지 않고 둘레에서 조금씩)
const ROAM = 2.5; // 섬 가운데에서 이만큼 안에서만 돌아다녀요
const TREE_GAP = 0.85; // 트리에 부딪히지 않게(트리 둘레 반지름)
/** 트리 자리 후보: 섬 오른쪽 위(화면 안쪽). 마일로가 노는 가운데를 비워 둬요. 첫 번째로 땅이 있는 곳에 세워요 */
const TREE_SPOTS: [number, number][] = [[1.7, -1.1], [1.5, -0.9], [1.9, -0.7], [1.3, -1.2], [1.2, -0.6]];
const SEEN_H = 5.6; // 섬(트리 · 기찻길 포함)이 잘리지 않으려면 세로로 보여야 하는 높이(섬 단위). 값은 눈으로 맞춘 것
const VIEW = 7.4; // 화면 가로에 보이는 섬 폭

type Kind = { outfit: MiloOutfit; speed: number; waddle: number; slide?: boolean; tricks: Trick[] };
type Trick = "hop" | "spin" | "look" | "wiggle";
const CAST: Kind[] = [
  { outfit: "santa", speed: 0.34, waddle: 0.7, tricks: ["hop", "look", "wiggle"] },
  { outfit: "elf", speed: 0.42, waddle: 0.8, tricks: ["hop", "look"] },
  { outfit: "snowman", speed: 0.22, waddle: 0, slide: true, tricks: ["look", "wiggle"] },
  { outfit: "reindeer", speed: 0.5, waddle: 0.5, tricks: ["hop", "look"] },
  { outfit: "bungeo", speed: 0.36, waddle: 1, tricks: ["wiggle", "look"] },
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
    const island = createIsland(HOME, [], { trees: false, calm });
    island.group.rotation.y = TURN;
    all.add(island.group);
    island.animate(0);
    island.group.updateMatrixWorld(true);
    const home = island.anchorOf(HOME);
    const at = home ? island.group.localToWorld(home) : new THREE.Vector3(); // 이 둘레를 마일로가 돌아다녀요. 첫 화면용 크리스마스 트리(christmasTree)는 오른쪽 위에 세워요

    // 땅 높이: 트리 둘레를 한 번만 재 두고(격자) 사이는 이어 붙여요. 섬 밖(바다)은 갈 수 없는 칸이에요
    const N = 33, step = (ROAM * 2) / (N - 1), ground = new Float32Array(N * N).fill(NaN);
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    const land = island.group.children.filter((c) => !c.userData.decor);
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
    /** 점 (px, pz) 와 선분 (ax, az)→(bx, bz) 사이 거리 */
    const segDist = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
      const dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz;
      const k = len ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / len)) : 0;
      return Math.hypot(ax + dx * k - px, az + dz * k - pz);
    };
    /**
     * 다음에 갈 곳: 지금 자리에서 STEP 안. 다른 마일로의 지금 자리 · 가는 곳 · 걷는 길과 GAP 이상 떨어지고,
     * 가는 길도 다른 마일로 곁을 지나지 않아요. 마땅한 곳이 없으면 제자리(쉬어요)
     */
    const pick = (w: Walker | null) => {
      for (let k = 0; k < 60; k++) {
        const a = Math.random() * Math.PI * 2;
        let x: number, z: number;
        if (w) { const d = 0.5 + Math.random() * (STEP - 0.5); x = w.x + Math.cos(a) * d; z = w.z + Math.sin(a) * d * 0.8; }
        else { const d = Math.sqrt(Math.random()) * ROAM; x = Math.cos(a) * d; z = Math.sin(a) * d * 0.8; }
        if (!walkable(x, z)) continue;
        if (z < -0.8 && Math.random() < 0.6) continue; // 화면 안쪽 끝보다 앞쪽을 더 자주 골라요
        const clear = walkers.every((o) => {
          if (o === w) return true;
          if (Math.hypot(o.tx - x, o.tz - z) < GAP || Math.hypot(o.x - x, o.z - z) < GAP) return false;
          if (!w) return true;
          if (segDist(o.x, o.z, w.x, w.z, x, z) < GAP || segDist(o.tx, o.tz, w.x, w.z, x, z) < GAP) return false; // 내 길 위에 있어요
          return !(o.mode === "walk" && segDist(x, z, o.x, o.z, o.tx, o.tz) < GAP); // 남의 걷는 길에 서지 않아요
        });
        if (clear) return [x, z] as const;
      }
      return w ? ([w.x, w.z] as const) : ([1.2, 0.6] as const);
    };
    for (const kind of CAST) {
      const body = buildMilo(kind.outfit);
      body.scale.setScalar(TALL / MILO_HEIGHT);
      body.traverse((c) => { c.castShadow = true; });
      all.add(body);
      const [x, z] = pick(null);
      const w: Walker = { kind, body, x, z, face: Math.random() * Math.PI * 2, tx: x, tz: z, mode: "rest", until: 0.5 + Math.random() * 3.5, phase: Math.random() * 10 };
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
          const bump = walkers.some((o) => o !== w && Math.hypot(o.x - w.x, o.z - w.z) < GAP && (o.x - w.x) * dx + (o.z - w.z) * dz > 0);
          if (bump) { // 앞에 다른 마일로가 있으면 멈춰 서서 쉬었다가 다른 데로 가요
            w.tx = w.x; w.tz = w.z; w.mode = "rest"; w.until = t + 1 + Math.random() * 1.5;
          } else if (left < 0.05) {
            w.mode = calm ? "rest" : Math.random() < 0.35 ? kind.tricks[Math.floor(Math.random() * kind.tricks.length)] : Math.random() < 0.5 ? "look" : "rest";
            w.until = t + (w.mode === "rest" ? 2.5 + Math.random() * 3 : 1.4);
          } else {
            const go = Math.min(left, kind.speed * (calm ? 0.5 : 1) * dt);
            const nx = w.x + (dx / left) * go, nz = w.z + (dz / left) * go;
            if (Math.hypot(nx - treeX, nz - treeZ) < TREE_GAP * 0.8) [w.tx, w.tz] = pick(w); // 트리를 뚫고 가지 않게 다른 데로
            else { w.x = nx; w.z = nz; }
            turnTo(w, Math.atan2(dx, dz), dt);
          }
          const gait = p * (kind.speed * 11 + 4);
          if (calm) { place(w); continue; }
          place(w, kind.slide ? 0 : Math.abs(Math.sin(gait)) * 0.03 * (kind.outfit === "reindeer" ? 1.6 : 1), kind.slide ? 0.05 : 0.03, Math.sin(gait) * 0.06 * kind.waddle);
          continue;
        }
        const k = 1 - (w.until - t) / 1.4; // 재주 진행(0 → 1)
        if (w.mode === "hop") place(w, Math.abs(Math.sin(k * Math.PI * 2)) * 0.14 * (1 - k * 0.3));
        else if (w.mode === "spin") { w.face += dt * Math.PI * 2 / 1.4; place(w, Math.sin(k * Math.PI) * 0.1); }
        else if (w.mode === "look") { turnTo(w, toCamera, dt); place(w, 0, -0.05, Math.sin(p * 3) * 0.06); }
        else if (w.mode === "wiggle") place(w, 0, 0, Math.sin(k * Math.PI * 4) * 0.1);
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
