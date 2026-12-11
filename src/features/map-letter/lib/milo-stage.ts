import * as THREE from "three";
import { MILO_HEIGHT, buildMilo, disposeMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";

/**
 * B2 3D 무대: 떠 있는 작은 눈섬 위에 마일로가 톡 나타나요 (#102).
 * - 옆으로 끌면 돌아가요(세로 스크롤은 막지 않아요). 가만히 두면 좌우로 살짝 흔들려요
 * - 모션 줄이기면 등장 · 흔들림 없이 바로 보여요
 * - WebGL 을 못 쓰면 null 을 돌려줘요(화면은 2D 그림 그대로)
 * three 는 이 파일을 import() 할 때만 받아요(첫 화면 번들에 안 들어가요)
 */
export type MiloStage = { setOutfit: (o: MiloOutfit) => void; dispose: () => void };

const POP_MS = 520;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export function createMiloStage(canvas: HTMLCanvasElement, { reducedMotion, onReady }: { reducedMotion: boolean; onReady: () => void }): MiloStage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // 3배는 폰에서 느려요
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // 색이 덜 바래요(피부가 회색으로 뜨지 않게)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 1.7, 6.6);
  camera.lookAt(0, 0.62, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c9bf, 1.6));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.2);
  sun.position.set(3, 6, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 3.5, bottom: -1 });
  sun.shadow.radius = 4;
  scene.add(sun);

  // 떠 있는 눈섬: 눈 덮인 윗면 + 풀 띠 + 흙 바위(거꾸로 된 원뿔) + 작은 나무 둘
  const island = new THREE.Group();
  const mat = (c: number, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.2, 0.16, 48), mat(0xf7f5f0));
  snow.position.y = -0.08; snow.receiveShadow = true;
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.12, 0.12, 48), mat(0x5a9a68));
  grass.position.y = -0.22;
  const rock = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.75, 10, 2), mat(0x9b7b5e, 0.95));
  rock.rotation.x = Math.PI; rock.position.y = -0.65;
  island.add(snow, grass, rock);
  for (const [x, z, h] of [[-0.9, -0.7, 0.55], [0.95, -0.55, 0.4]]) {
    const tree = new THREE.Mesh(new THREE.ConeGeometry(h * 0.38, h, 7), mat(0x2f6b47));
    tree.position.set(x, h / 2, z); tree.castShadow = true;
    island.add(tree);
  }
  scene.add(island);

  const holder = new THREE.Group(); // 끌어서 돌리기 · 등장 크기
  scene.add(holder);
  let milo: THREE.Group | null = null;
  let popAt = -1, angle = 0, dragging = false, lastX = 0, idleAt = performance.now();

  const setOutfit = (o: MiloOutfit) => {
    if (milo) { holder.remove(milo); disposeMilo(milo); }
    milo = buildMilo(o);
    milo.scale.setScalar(1.75 / MILO_HEIGHT);
    holder.add(milo);
    popAt = reducedMotion ? -1 : performance.now();
  };

  // 옆으로 끌어 돌리기. 손을 떼면 1.5초 뒤 다시 살짝 흔들려요
  const down = (e: PointerEvent) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    angle += (e.clientX - lastX) * 0.012; lastX = e.clientX;
  };
  const up = () => { dragging = false; idleAt = performance.now(); };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let first = true;
  renderer.setAnimationLoop((now) => {
    const sway = !reducedMotion && !dragging && now - idleAt > 1500;
    if (sway) angle += (Math.sin((now - idleAt) / 1400) * 0.35 - angle) * 0.02; // 정면 둘레로 살짝
    holder.rotation.y = angle;
    if (!reducedMotion) island.position.y = Math.sin(now / 900) * 0.04;
    holder.position.y = island.position.y;
    if (popAt >= 0) {
      const t = Math.min((now - popAt) / POP_MS, 1);
      holder.scale.setScalar(Math.max(easeOutBack(t), 0.001));
      holder.position.y += (1 - t) * 0.6; // 위에서 톡
      if (t >= 1) popAt = -1;
    } else holder.scale.setScalar(1);
    renderer.render(scene, camera);
    if (first) { first = false; onReady(); }
  });

  return {
    setOutfit,
    dispose: () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      if (milo) disposeMilo(milo);
      disposeMilo(island);
      renderer.dispose();
    },
  };
}
