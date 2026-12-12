import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MILO_HEIGHT, buildMilo, disposeMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";

/**
 * B2 3D 무대 (#102): 밤하늘에 떠 있는 눈섬 위로 마일로가 떨어지며 나타나요.
 * - 섬 · 나무 · 눈 · 가로등 빛 · 등장(탄성 착지 → 반짝이 + 발밑 빛)은 3D 시안(milo-3d-preview)과 같아요
 * - 카메라가 천천히 섬 둘레를 돌고, 끌면 돌려 보고 두 손가락으로 당기면 가까이 봐요
 * - 모션 줄이기면 돌기 · 등장 · 눈 없이 바로 보여요
 * - WebGL 을 못 쓰면 null 을 돌려줘요(화면은 2D 그림 그대로)
 * three 는 이 파일을 import() 할 때만 받아요(첫 화면 번들에 안 들어가요)
 */
export type MiloStage = { setOutfit: (o: MiloOutfit) => void; dispose: () => void };

const HEIGHT = 1.5; // 섬 위 마일로 키 (섬 지름 6 기준)
const SPAWN_S = 0.9, SPARK_S = 1.2;
const easeOutBack = (t: number) => 1 + 3.2 * (t - 1) ** 3 + 2.2 * (t - 1) ** 2;

export function createMiloStage(canvas: HTMLCanvasElement, { reducedMotion, onReady }: { reducedMotion: boolean; onReady: () => void }): MiloStage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // 3배는 폰에서 느려요
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r187 에서 PCFSoft 가 빠지고 PCF 가 부드러워졌어요

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0f2a20, 14, 30);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 4.5, 15);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.2, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 7; controls.maxDistance = 20;
  controls.minPolarAngle = 0.6; controls.maxPolarAngle = 1.45;
  controls.autoRotate = !reducedMotion; controls.autoRotateSpeed = 0.6;

  // 빛: 달빛 + 금색 가로등 + 하늘/땅 반사
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x1d4534, 1.4));
  const moon = new THREE.DirectionalLight(0xffffff, 2.2);
  moon.position.set(4, 9, 5); moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(moon);
  const lamp = new THREE.PointLight(0xffc95c, 18, 8, 2);
  lamp.position.set(-2.2, 1.6, 1.4);
  scene.add(lamp);

  // 섬: 눈 덮인 윗면 + 풀 띠 + 울퉁불퉁한 흙 바위(거꾸로 된 원뿔) + 나무 넷
  const island = new THREE.Group();
  scene.add(island);
  const mat = (c: number, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(3, 2.9, 0.35, 14, 1), mat(0xf3f6f8, 0.8));
  top.position.y = -0.175; top.receiveShadow = true;
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(3.02, 2.75, 0.25, 14, 1), mat(0x4d8a5a));
  grass.position.y = -0.45;
  const rockGeo = new THREE.ConeGeometry(2.75, 2.8, 14, 3).rotateX(Math.PI);
  const rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const y = rp.getY(i);
    if (y > -1.3 && y < 1.3) { rp.setX(i, rp.getX(i) * (0.85 + Math.random() * 0.3)); rp.setZ(i, rp.getZ(i) * (0.85 + Math.random() * 0.3)); }
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, mat(0xc79a6b));
  rock.position.y = -1.98;
  island.add(top, grass, rock);
  for (const [x, z, s] of [[-1.9, -1.0, 1.1], [1.8, -1.4, 0.9], [2.1, 0.6, 0.7], [-1.4, 1.5, 0.6]]) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 6), mat(0x7a5236));
    trunk.position.y = 0.15; g.add(trunk);
    for (const [r, h, y] of [[0.5, 0.6, 0.55], [0.4, 0.5, 0.9], [0.28, 0.4, 1.2]]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat(0x2f6b47)); c.position.y = y; c.castShadow = true;
      const snow = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.35, 7), mat(0xffffff)); snow.position.y = y + h * 0.33;
      g.add(c, snow);
    }
    g.position.set(x, 0, z); g.scale.setScalar(s);
    island.add(g);
  }
  // 마일로 발밑 빛
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffc95c, transparent: true, opacity: 0, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01;
  island.add(glow);

  // 내리는 눈
  const N = 400, fp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { fp[i * 3] = (Math.random() - 0.5) * 16; fp[i * 3 + 1] = Math.random() * 10 - 2; fp[i * 3 + 2] = (Math.random() - 0.5) * 16; }
  const flakes = new THREE.BufferGeometry();
  flakes.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  const flakeMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.8 });
  scene.add(new THREE.Points(flakes, flakeMat));

  // 등장 반짝이
  const sparks = new THREE.Group();
  scene.add(sparks);
  const sparkGeo = new THREE.OctahedronGeometry(0.05);
  const burst = () => {
    for (let i = 0; i < 24; i++) {
      const s = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: i % 3 ? 0xf2c063 : 0xffffff, transparent: true }));
      const a = (i / 24) * Math.PI * 2;
      s.userData = { v: new THREE.Vector3(Math.cos(a) * 1.6, 1.5 + Math.random() * 1.5, Math.sin(a) * 1.6), life: 0 };
      s.position.set(0, island.position.y + 0.3, 0);
      sparks.add(s);
    }
  };

  const holder = new THREE.Group(); // 등장 크기 · 높이
  scene.add(holder);
  let milo: THREE.Group | null = null;
  let spawnT = -1;
  const setOutfit = (o: MiloOutfit) => {
    if (milo) { holder.remove(milo); disposeMilo(milo); }
    milo = buildMilo(o);
    milo.scale.setScalar(HEIGHT / MILO_HEIGHT);
    holder.add(milo);
    if (reducedMotion) { glowMat.opacity = 0.35; return; }
    spawnT = 0; holder.scale.setScalar(0.001); glowMat.opacity = 0;
  };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const timer = new THREE.Timer(); // r183 부터 Clock 대신 Timer
  timer.connect(document); // 탭이 가려졌다 돌아와도 한 번에 크게 뛰지 않게
  let first = true;
  renderer.setAnimationLoop((now) => {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
    if (!reducedMotion) island.position.y = Math.sin(t * 0.8) * 0.08; // 섬이 둥실
    if (spawnT >= 0) { // 위에서 떨어지며 커지고 → 탄성 착지 → 반짝이 + 발밑 빛
      spawnT += dt / SPAWN_S;
      const k = Math.min(spawnT, 1);
      holder.scale.setScalar(Math.max(easeOutBack(k), 0.001));
      holder.position.y = island.position.y + (1 - k) * 2.5;
      glowMat.opacity = 0.35 * k;
      if (spawnT >= 1) { spawnT = -1; burst(); }
    } else {
      holder.scale.setScalar(1);
      holder.position.y = island.position.y + (reducedMotion ? 0 : Math.abs(Math.sin(t * 2)) * 0.04); // 가볍게 통통
    }
    for (const s of [...sparks.children] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]) {
      s.userData.life += dt; s.userData.v.y -= 4 * dt;
      s.position.addScaledVector(s.userData.v, dt); s.rotation.y += dt * 6;
      s.material.opacity = 1 - s.userData.life / SPARK_S;
      if (s.userData.life > SPARK_S) { sparks.remove(s); s.material.dispose(); }
    }
    if (!reducedMotion) {
      for (let i = 0; i < N; i++) { fp[i * 3 + 1] -= dt * 0.5; if (fp[i * 3 + 1] < -3) fp[i * 3 + 1] = 8; }
      flakes.attributes.position.needsUpdate = true;
    }
    controls.update();
    renderer.render(scene, camera);
    if (first) { first = false; onReady(); }
  });

  return {
    setOutfit,
    dispose: () => {
      renderer.setAnimationLoop(null);
      timer.dispose();
      ro.disconnect();
      controls.dispose();
      if (milo) disposeMilo(milo);
      disposeMilo(island);
      sparks.children.forEach((s) => ((s as THREE.Mesh).material as THREE.Material).dispose());
      sparkGeo.dispose(); flakes.dispose(); flakeMat.dispose();
      renderer.dispose();
    },
  };
}
