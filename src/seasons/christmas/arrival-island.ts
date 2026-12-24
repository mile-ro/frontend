import * as THREE from "three";
import { MILO_HEIGHT, buildMilo, disposeMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";
import { christmasTree } from "@/seasons/christmas/xmas-tree";

/**
 * C05 12/25 0시 오픈 (#134): 떠 있는 동그란 눈섬 + 가운데 크리스마스 트리 + 도착한 요정 모두.
 * 요정은 모두 화면 쪽을 보고, 저마다 다른 박자로 통통 튀어요. 섬은 고정(돌리거나 당길 수 없어요).
 * - 끊기지 않게: 옷마다 한 번만 만든 마일로를 clone(모양 · 재질 공유)해 세우고, 그림자는 트리 · 섬만 한 번 그려요. 픽셀 비율 1.25 · 60fps 까지.
 *   요정이 아주 많으면 MAX_ELVES 명까지만 세워요(숫자는 화면 글자가 알려요)
 * - snapshot(): 지금 모습을 투명 PNG 주소로 (스토리 카드 가운데 그림)
 * - pause(true): 위에 다른 화면(공유)이 덮여 있는 동안 그리기를 멈춰요
 * 동작 줄이기면 튀지 않아요. WebGL 을 못 쓰면 null(화면은 글자만). three 는 이 파일을 import() 할 때만 받아요
 * 스토리 영상(#195)은 같은 섬을 createStoryIsland 로 한 장면씩 그려요(요정 자리 · 박자만 달라요)
 */
export type ArrivalIsland = { snapshot: () => string | null; pause: (paused: boolean) => void; dispose: () => void };

export const MAX_ELVES = 36;
const R = 2.4; // 섬 반지름
const CAP = 0.15; // 눈 덮인 윗면이 가운데에서 솟은 정도
const top = (x: number, z: number) => 0.1 + CAP * Math.sqrt(Math.max(0, R * R - x * x - z * z)); // 눈 윗면 높이
const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

/** 같은 수면 늘 같은 자리 (들어올 때마다 바뀌지 않게) */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * 요정 자리: 트리 둘레 도넛 모양에 고르게(황금각). 트리 바로 뒤(화면에서 가려지는 곳)는 비워요.
 * 앞쪽부터 채워서 적을 때는 앞에 모여 서요
 */
function spots(n: number) {
  const out: [number, number][] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; out.length < n && i < n * 4; i++) {
    const t = (i + 0.5) / (n * 1.6 + 6);
    const r = 0.95 + Math.sqrt(t) * 1.15; // 0.95 ~ 2.1
    const a = Math.PI / 2 + i * golden; // 앞(+z)에서 시작
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z < -0.2 && Math.abs(x) < 0.85) continue; // 트리 뒤
    out.push([x, z]);
  }
  return out.sort((a, b) => a[1] - b[1]); // 뒤에서 앞으로
}

function newRenderer(canvas: HTMLCanvasElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // 그림자는 트리 · 섬만, 한 번만 그려요
  renderer.shadowMap.needsUpdate = true;
  return renderer;
}

type Beat = { period: number; rest: number; height: number };
/** 섬 · 트리 · 요정 · 빛 · 카메라. at: 요정 자리(없으면 트리 둘레에 고르게), beat: 튀는 박자 */
function buildScene(outfits: MiloOutfit[], { at, size, beat, reducedMotion }: { at?: [number, number][]; size?: number; beat: (rand: () => number) => Beat; reducedMotion: boolean }) {
  const scene = new THREE.Scene();

  // 섬: 눈 덮인 둥근 윗면 + 흙 띠 + 아래로 뾰족한 바위(떠 있는 섬)
  const snow = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf4f7fb, { flatShading: false }));
  snow.scale.y = CAP;
  snow.position.y = 0.1;
  snow.receiveShadow = true;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.93, 0.36, 64), mat(0x7a5236, { flatShading: false }));
  soil.position.y = -0.08;
  const rock = new THREE.Mesh(new THREE.ConeGeometry(R * 0.93, 1.9, 9), mat(0x54402f));
  rock.rotation.x = Math.PI;
  rock.position.y = -1.21;
  const rock2 = new THREE.Mesh(new THREE.ConeGeometry(R * 0.5, 1.1, 7), mat(0x463527));
  rock2.rotation.x = Math.PI;
  rock2.position.set(0.7, -0.75, 0.6);
  scene.add(snow, soil, rock, rock2);

  const tree = christmasTree();
  tree.scale.setScalar(1.3);
  tree.position.set(0, top(0, 0) - 0.04, -0.15);
  tree.traverse((o) => { o.castShadow = true; });
  scene.add(tree);

  // 요정: 옷마다 하나만 만들고 clone. 많을수록 조금 작게
  const shown = outfits.slice(0, MAX_ELVES);
  const tall = size ?? Math.max(0.42, 0.8 - Math.max(0, shown.length - 4) * 0.02);
  const models = new Map<MiloOutfit, THREE.Group>();
  const modelOf = (o: MiloOutfit) => {
    let m = models.get(o);
    if (!m) {
      m = buildMilo(o);
      // 요정은 그림자를 만들지 않아요(움직이는 그림자를 매 장면 다시 그리면 휴대폰에서 끊겨요)
      models.set(o, m);
    }
    return m;
  };
  const rand = seeded(1225 + shown.length);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const elves = (at ?? spots(shown.length)).slice(0, shown.length).map(([x, z], i) => {
    const body = modelOf(shown[i]).clone();
    body.scale.setScalar(tall / MILO_HEIGHT);
    const holder = new THREE.Group();
    holder.position.set(x, top(x, z) - 0.02, z);
    holder.add(body);
    scene.add(holder);
    return { holder, body, base: holder.position.y, phase: rand() * 10, ...beat(rand) };
  });

  // 빛: 첫 화면 섬과 같은 달빛 + 따뜻한 앞빛 + 트리 불빛
  const moon = new THREE.DirectionalLight(0xc9d8f2, 1.9);
  moon.position.set(-4, 7, 4);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.normalBias = 0.02;
  Object.assign(moon.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2 });
  const front = new THREE.DirectionalLight(0xffd9b0, 1);
  front.position.set(2, 3, 8);
  const lamp = new THREE.PointLight(0xffa238, 6, 4.5, 1.4);
  lamp.position.set(0, 1.4, 0.9);
  scene.add(moon, front, lamp, new THREE.HemisphereLight(0x9db8e0, 0xb8742e, 0.95));

  // 카메라: 비스듬히 위에서. 세로로 긴 화면이면 섬 너비가 다 들어오게 물러나요
  const target = new THREE.Vector3(0, 0.45, 0);
  const fit = (w: number, h: number) => {
    camera.aspect = w / h;
    const v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const distW = (R + 0.35) / (Math.tan(v) * camera.aspect); // 섬 너비 + 여유
    const distH = 2.6 / Math.tan(v); // 트리 꼭대기 ~ 바위 끝
    const dist = Math.max(distW, distH);
    camera.position.set(0, target.y + dist * 0.36, dist * 0.93);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    // 모두 화면 쪽을 봐요
    for (const e of elves) e.holder.rotation.y = Math.atan2(camera.position.x - e.holder.position.x, camera.position.z - e.holder.position.z);
  };

  const twinkle = tree.userData.twinkle as ((t: number) => void) | undefined;
  const pose = (t: number) => {
    twinkle?.(t);
    for (const e of elves) {
      if (reducedMotion) { e.holder.position.y = e.base; continue; }
      // 한 번 튀고(period) 잠깐 쉬어요(rest). 내려앉을 때 살짝 눌려요
      const cycle = e.period + e.rest, k = ((t + e.phase) % cycle) / e.period;
      if (k <= 1) {
        const up = Math.sin(Math.PI * k);
        e.holder.position.y = e.base + up * e.height;
        const squash = k < 0.12 || k > 0.88 ? 0.95 : 1 + up * 0.03;
        e.body.scale.set(tall / MILO_HEIGHT * (2 - squash), tall / MILO_HEIGHT * squash, tall / MILO_HEIGHT * (2 - squash));
      } else {
        e.holder.position.y = e.base;
        e.body.scale.setScalar(tall / MILO_HEIGHT);
      }
    }
  };

  const dispose = () => {
    models.forEach((m) => disposeMilo(m));
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
    });
  };
  return { scene, camera, elves, tall, fit, pose, dispose };
}

export function createArrivalIsland(canvas: HTMLCanvasElement, { outfits, reducedMotion }: { outfits: MiloOutfit[]; reducedMotion: boolean }): ArrivalIsland | null {
  const renderer = newRenderer(canvas);
  if (!renderer) return null;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); // 모바일 배터리 · 발열
  // 박자: 0.5 ~ 0.7초 동안 낮게 한 번 튀고 2 ~ 5초 쉬어요. 한꺼번에 튀지 않게 저마다 다른 때
  const { scene, camera, fit, pose, dispose } = buildScene(outfits, { reducedMotion, beat: (rand) => ({ period: 0.5 + rand() * 0.2, rest: 2 + rand() * 3, height: 0.05 + rand() * 0.05 }) });
  const size = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    fit(w, h);
  };
  size();
  const resize = new ResizeObserver(size);
  resize.observe(canvas);

  let raf = 0;
  let last = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (now - last < 14) return; // 120Hz 화면에서도 60fps 까지만 그려요
    last = now;
    pose(now / 1000);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return {
    pause: (paused) => {
      cancelAnimationFrame(raf);
      if (!paused) raf = requestAnimationFrame(frame);
    },
    // 그린 직후 같은 흐름에서 읽어야 그림이 남아 있어요(preserveDrawingBuffer 없이)
    snapshot: () => {
      try {
        renderer.render(scene, camera);
        return canvas.toDataURL("image/png");
      } catch {
        return null;
      }
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      dispose();
      renderer.dispose();
    },
  };
}

/** 오픈 섬을 한 장만 그려요(편지 모아 보기 · 저장한 파일의 맨 위 그림). 투명 그림 주소. WebGL 을 못 쓰면 null */
export function drawArrivalIsland(outfits: MiloOutfit[], w: number, h: number): string | null {
  const canvas = document.createElement("canvas");
  const renderer = newRenderer(canvas);
  if (!renderer) return null;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  const { scene, camera, fit, pose, dispose } = buildScene(outfits, { reducedMotion: true, beat: () => ({ period: 1, rest: 1, height: 0 }) });
  fit(w, h);
  pose(0);
  renderer.render(scene, camera);
  const url = canvas.toDataURL("image/webp", 0.9);
  dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}

/** 스토리 영상 요정: 트리 왼쪽 둘 · 오른쪽 둘 (앞 둘이 말풍선을 말해요) */
export const STORY_CAST: MiloOutfit[] = ["snowman", "santa", "reindeer", "elf"];
const STORY_AT: [number, number][] = [[-1.75, -0.35], [-0.95, 0.75], [0.95, 0.75], [1.75, -0.3]];
export type StoryIsland = {
  /** t 초의 모습을 그려요. 그린 직후 같은 흐름에서 canvas 를 읽어요 */
  render: (t: number) => void;
  /** 요정 머리 위 자리 (canvas 픽셀) */
  headOf: (i: number) => { x: number; y: number };
  dispose: () => void;
};

/** 스토리 영상(#195)의 섬. 화면에 붙이지 않은 canvas 에 w×h 로 한 장면씩 그려요. 요정은 콩콩 자주 튀어요 */
export function createStoryIsland(canvas: HTMLCanvasElement, w: number, h: number): StoryIsland | null {
  const renderer = newRenderer(canvas);
  if (!renderer) return null;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  const { scene, camera, elves, tall, fit, pose, dispose } = buildScene(STORY_CAST, {
    at: STORY_AT,
    size: 1.05, // 넷뿐이라 크게
    reducedMotion: false,
    beat: (rand) => ({ period: 0.42 + rand() * 0.1, rest: 0.35 + rand() * 0.5, height: 0.09 + rand() * 0.04 }),
  });
  fit(w, h);
  const v = new THREE.Vector3();
  return {
    render: (t) => {
      pose(t);
      renderer.render(scene, camera);
    },
    headOf: (i) => {
      const e = elves[i];
      v.set(e.holder.position.x, e.base + tall * 1.02, e.holder.position.z).project(camera);
      return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h };
    },
    dispose: () => {
      dispose();
      renderer.dispose();
    },
  };
}
