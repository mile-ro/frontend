import * as THREE from "three";
import { createIsland } from "@/entities/christmas-map/island";

/**
 * A2 이름 정하기 3D 미리 보기 (#132). 편지가 없는 빈 섬이 비스듬히 내려다보이며 천천히 돌아요. 손으로 돌리거나 당길 수 없어요.
 * 동작 줄이기면 돌지 않아요. three 는 이 파일을 import() 할 때만 받아요
 */
export type IslandPreview = { dispose: () => void };

const HOME = "30170"; // 빈 섬이라 아무 지역이나. 첫 화면 섬과 같아요
const SPIN = 0.18; // 초당 회전(라디안)
const ELEV = 0.55; // 내려다보는 각(약 31°)
const FILL = 0.9; // 칸 안에 섬이 차는 정도(작을수록 크게)

export function createIslandPreview(canvas: HTMLCanvasElement, { reducedMotion }: { reducedMotion: boolean }): IslandPreview | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const island = createIsland(HOME, [], { calm: reducedMotion });
  const turn = new THREE.Group(); // 가운데를 축으로 돌게 섬을 한 번 감싸요
  scene.add(turn);
  turn.add(island.group);
  island.animate(0);
  island.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(island.group);
  const center = box.getCenter(new THREE.Vector3());
  island.group.position.sub(new THREE.Vector3(center.x, 0, center.z)); // 가로 가운데를 원점에
  const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;

  // 빛: 지도(MapScene)와 같은 달빛 + 하늘/땅 반사 + 앞쪽 따뜻한 보조광
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x1d4534, 1.5));
  const moon = new THREE.DirectionalLight(0xffffff, 2.1);
  moon.position.set(-3, 8, 4);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.normalBias = 0.015;
  Object.assign(moon.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius });
  const warm = new THREE.DirectionalLight(0xffd9a0, 0.5);
  warm.position.set(3, 2, 6);
  scene.add(moon, warm);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const fit = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const v = THREE.MathUtils.degToRad(camera.fov) / 2, hz = Math.atan(Math.tan(v) * camera.aspect);
    const dist = (radius / Math.sin(Math.min(v, hz))) * FILL;
    camera.position.set(0, Math.sin(ELEV) * dist, Math.cos(ELEV) * dist);
    camera.lookAt(0, 0.2, 0);
    camera.updateProjectionMatrix();
  };
  fit();
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);

  let raf = 0, last = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!reducedMotion) turn.rotation.y += dt * SPIN;
    island.animate(reducedMotion ? 0 : now / 1000);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return {
    dispose: () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line)) return;
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
      });
      renderer.dispose();
    },
  };
}
