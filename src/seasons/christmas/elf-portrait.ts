import * as THREE from "three";
import { loadFaceTexture } from "./face-texture";
import { buildMilo, disposeMilo, type MiloOutfit } from "./milo-3d";

/**
 * 요정 한 명씩 그린 그림 (편지 모아 보기 · 저장한 파일 · 편지 그림). 섬에 서 있는 3D 마일로를 앞에서 찍은 투명 그림이에요.
 * 한 캔버스로 차례로 찍고 dispose 해요(요정마다 캔버스를 두면 폰에서 WebGL 이 모자라요). WebGL 을 못 쓰면 null
 */
export type ElfPortraits = {
  /** 그림 주소(data:). 얼굴 사진을 못 불러오면 원래 얼굴로 그려요 */
  draw: (outfit: MiloOutfit, faceUrl?: string | null) => Promise<string>;
  dispose: () => void;
};

const SIZE = 480; // 편지 그림에 400 으로 크게 들어가요

export function createElfPortraits(): ElfPortraits | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: document.createElement("canvas"), antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-2, 5, 6);
  const warm = new THREE.DirectionalLight(0xffd9b0, 0.8);
  warm.position.set(4, 2, 4);
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x4a4038, 1.5), key, warm);
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 50);

  return {
    draw: async (outfit, faceUrl) => {
      const face = faceUrl ? await loadFaceTexture(faceUrl).catch(() => null) : null;
      const map = face && new THREE.CanvasTexture(face.canvas);
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      const milo = buildMilo(outfit, face && map ? { map, skin: face.skin } : null);
      scene.add(milo);
      milo.updateMatrixWorld(true);
      // 뿔 · 모자 · 꼬리까지 다 들어오게 옷마다 맞춰요
      const box = new THREE.Box3().setFromObject(milo), at = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      const dist = (Math.max(s.x, s.y) / 2 + 0.06) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + s.z / 2;
      camera.position.set(at.x, at.y + dist * 0.06, at.z + dist);
      camera.lookAt(at);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL("image/webp", 0.9); // webp 를 못 만드는 브라우저는 png 로 나와요
      scene.remove(milo);
      disposeMilo(milo);
      map?.dispose();
      return url;
    },
    dispose: () => {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
