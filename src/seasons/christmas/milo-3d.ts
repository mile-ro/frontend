import * as THREE from "three";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";

/**
 * 3D 마일로 (B2 옷 고르기, #102). 도형만으로 만들어서 GLB 를 받지 않아요.
 * 공통 몸(얼굴 · 큰 귀 · 앞머리 · 몸통 · 손) + 갈아 끼우는 옷. 새 옷은 OUTFITS 에 하나 더하고 objects.ts MILO_OUTFITS 에 이어 주면 돼요.
 * 앞쪽이 +z, 바닥이 y=0. 키는 옷과 상관없이 MILO_HEIGHT 로 맞춰요(뿔 · 방울은 위로 더 나가도 돼요)
 */
export const MILO_HEIGHT = 1.62;
export type MiloOutfit = "santa" | "elf" | "snowman" | "reindeer" | "bungeo";

type Vec = [number, number, number];
type Look = { body: number; nose?: number; cheek?: boolean };
const SKIN = 0xf6c8aa, HAIR = 0x8a5a3c, WHITE = 0xf8f4ec, RED = 0xd23f3a, GREEN = 0x3f9353;
const HEAD = new THREE.Vector3(0, 1.06, 0), HR = 0.5; // 머리 중심 · 반지름

const clay = (color: number, roughness = 0.62) => new THREE.MeshStandardMaterial({ color, roughness });

function kit(g: THREE.Group) {
  const add = (geo: THREE.BufferGeometry, m: number | THREE.Material, p: Vec = [0, 0, 0], s: Vec = [1, 1, 1], r: Vec = [0, 0, 0]) => {
    const o = new THREE.Mesh(geo, typeof m === "number" ? clay(m) : m);
    o.position.set(...p); o.scale.set(...s); o.rotation.set(...r); o.castShadow = true;
    g.add(o);
    return o;
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, 40, 28);
  /** 점들을 지나는 둥근 관(뿔), 양 끝은 공으로 막아요 */
  const tube = (pts: Vec[], r: number, m: number) => {
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 24, r, 16), m);
    add(ball(r), m, pts[0]); add(ball(r), m, pts[pts.length - 1]);
  };
  /** 머리 앞쪽 표면의 점 (x, y → z) */
  const onHead = (x: number, y: number, out = 0): Vec => {
    const dx = x / (HR * 1.04), dy = (y - HEAD.y) / (HR * 0.98);
    return [x, y, HR * 0.95 * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) + out];
  };
  return { add, ball, tube, onHead };
}
type Kit = ReturnType<typeof kit>;

function base({ add, ball, onHead }: Kit, look: Look, face: THREE.Texture | null) {
  // 몸통: 아래가 넓고 둥근 종
  const body: [number, number][] = [[0, 0], [0.36, 0], [0.44, 0.06], [0.47, 0.2], [0.45, 0.38], [0.38, 0.52], [0.24, 0.6], [0, 0.62]];
  add(new THREE.LatheGeometry(body.map(([x, y]) => new THREE.Vector2(x, y)), 48), look.body);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.12, 0.16, 10, 20), look.body, [s * 0.42, 0.34, 0.02], [1, 1, 1], [0, 0, s * 0.5]); // 소매
    add(ball(0.13), SKIN, [s * 0.5, 0.18, 0.06]); // 손
    const ear = new THREE.ConeGeometry(0.19, 0.5, 32).translate(0, 0.25, 0);
    add(ear, SKIN, [s * 0.44, HEAD.y + 0.02, -0.04], [1, 1, 0.6], [0, -s * 0.15, -s * 0.95]);
    add(ear, 0xefb9a4, [s * 0.47, HEAD.y + 0.03, 0.02], [0.6, 0.78, 0.4], [0, -s * 0.15, -s * 0.95]); // 귀 안쪽
    if (face) continue; // 사진 얼굴이면 눈 · 볼은 사진이 대신해요
    add(ball(0.055), clay(0x141110, 0.25), onHead(s * 0.18, HEAD.y - 0.02, -0.015), [1, 1.1, 0.7]); // 눈
    if (look.cheek) add(ball(0.08), clay(0xf3a69b, 0.9), onHead(s * 0.27, HEAD.y - 0.15, -0.045), [1, 0.7, 0.3]);
  }
  const head = add(ball(HR), SKIN, HEAD.toArray() as Vec, [1.04, 0.98, 0.95]);
  if (face) return photoFace(add, head, face);
  add(ball(0.085), look.nose ?? 0xf3c0a7, onHead(0, HEAD.y - 0.12, -0.02), [1, 0.95, 1.05]);
  // 앞머리: 이마 위로 두 갈래
  for (const [x, dy, rz] of [[-0.11, 0.21, -0.35], [0.12, 0.2, 0.4]]) add(ball(0.14), HAIR, onHead(x, HEAD.y + dy, -0.07), [1.2, 0.62, 0.55], [-0.45, 0, rz]);
}

/**
 * 사진 얼굴 (#110): 머리 앞면에 정면에서 비춘 데칼(DecalGeometry)로 붙여요. 머리 곡면을 그대로 따라서 돌려 보면 얼굴이 머리와 같이 휘어요.
 * 모자 테두리 · 후드 구멍 아래에 오게 조금 내려 두고, 밤 조명에 어두워지지 않게 사진 자체를 살짝 빛나게 해요
 */
const FACE_D = 0.7; // 얼굴 지름 (머리 지름 약 1.04)
function photoFace(add: Kit["add"], head: THREE.Mesh, map: THREE.Texture) {
  head.updateMatrixWorld(true); // 아직 부모가 없어서 그룹 기준 좌표예요
  const geo = new DecalGeometry(head, new THREE.Vector3(0, HEAD.y - 0.05, HR * 0.8), new THREE.Euler(), new THREE.Vector3(FACE_D, FACE_D, 0.5));
  const m = new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: 0.8, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.28,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
  });
  add(geo, m).castShadow = false;
}

/** 끝이 옆으로 휘는 산타 모자. stripes: 테두리 위 띠 색 */
function santaHat({ add, ball }: Kit, hat: number, rim: number, stripes: number[] = []) {
  const BY = HEAD.y + 0.34, H = 0.95;
  // t(0 아래 ~ 1 끝) 높이의 둘레 반지름 · 옆으로 휜 정도 · 높이
  const radius = (t: number) => 0.5 * (1 - t) * (1 + 0.25 * Math.sin(Math.PI * t) * (1 - t));
  const shift = (t: number) => 0.5 * t ** 2.2, lift = (t: number) => t * H - 0.3 * t ** 2.4;
  add(new THREE.TorusGeometry(0.5, 0.15, 24, 64), rim, [0, BY, 0], [1, 1, 0.92], [Math.PI / 2, 0, 0]);
  const cone = new THREE.ConeGeometry(0.5, H, 48, 24, true).translate(0, H / 2, 0);
  const p = cone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / H, k = radius(t) / (0.5 * (1 - t) || 1);
    p.setXYZ(i, p.getX(i) * k + shift(t), lift(t), p.getZ(i) * k * 0.92);
  }
  cone.computeVertexNormals();
  add(cone, hat, [0, BY + 0.05, 0]);
  add(ball(0.15), rim, [shift(1), BY + 0.05 + lift(1), 0]);
  stripes.forEach((c, i) => {
    const t = (0.2 + i * 0.04) / H;
    add(new THREE.TorusGeometry(radius(t) + 0.004, 0.018, 8, 64), c, [shift(t), BY + 0.05 + lift(t), 0], [1, 1, 0.92], [Math.PI / 2, 0, 0]);
  });
}

/** 얼굴만 뚫린 후드(동물 · 붕어빵 옷). sx: 옆으로 늘리기 */
function hood({ add }: Kit, color: number, sx = 1) {
  const m = clay(color); m.side = THREE.DoubleSide;
  const open = 0.7, R = 0.62, tilt = 0.12; // 앞 구멍 크기 · 살짝 아래를 보게
  add(new THREE.SphereGeometry(R, 64, 40, 0, Math.PI * 2, open, Math.PI - open), m, [0, HEAD.y + 0.05, -0.05], [sx, 1, 0.95], [Math.PI / 2 - tilt, 0, 0]);
  const rz = R * Math.cos(open) * 0.95;
  add(new THREE.TorusGeometry(R * Math.sin(open), 0.055, 20, 64), m, [0, HEAD.y + 0.05 - rz * Math.sin(tilt), -0.05 + rz * Math.cos(tilt)], [sx * 0.98, 1, 1], [-tilt, 0, 0]);
}

/** 평평한 판(꼬리 · 지느러미): 0,0 에서 시작하는 2차 곡선들 */
function fin(curves: [number, number, number, number][], depth: number) {
  const s = new THREE.Shape(); s.moveTo(0, 0);
  for (const [a, b, c, d] of curves) s.quadraticCurveTo(a, b, c, d);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16 });
}

const OUTFITS: Record<MiloOutfit, { look: Look; wear: (k: Kit) => void }> = {
  santa: { look: { body: 0xd9453f }, wear: (k) => santaHat(k, 0xd9453f, WHITE) },
  elf: { look: { body: 0x4f9e5c }, wear: (k) => santaHat(k, 0x4f9e5c, WHITE) },
  snowman: {
    look: { body: 0xf6f3ee },
    wear: (k) => {
      const { add, ball } = k;
      santaHat(k, 0xf6f3ee, 0xf6f3ee, [RED, GREEN]);
      for (const y of [0.42, 0.28, 0.14]) add(ball(0.04), clay(0x2a2523, 0.4), [0, y, Math.sqrt(0.46 ** 2 - (y - 0.22) ** 2) * 0.98], [1, 1, 0.6]); // 단추
      const n = 16; // 목도리: 줄무늬 도넛 + 늘어진 끝
      for (let i = 0; i < n; i++) add(new THREE.TorusGeometry(0.33, 0.08, 16, 12, (Math.PI * 2) / n + 0.01), i % 2 ? GREEN : RED, [0, 0.6, 0], [1, 1, 0.95], [Math.PI / 2, 0, (i * Math.PI * 2) / n]);
      for (let i = 0; i < 5; i++) add(new THREE.CapsuleGeometry(0.045, 0.1, 6, 12), i % 2 ? GREEN : RED, [0.2, 0.53 - i * 0.085, 0.39 - i * 0.012], [1, 1, 0.7], [0, 0, Math.PI / 2 + 0.06]);
    },
  },
  reindeer: {
    look: { body: 0x9a6440, nose: 0xd8332e, cheek: true },
    wear: (k) => {
      const { add, ball, tube } = k, fur = 0x9a6440, horn = 0x7b4a2c, y = HEAD.y;
      hood(k, fur);
      add(ball(0.3), 0xf1e1c4, [0, 0.27, 0.37], [0.75, 0.8, 0.4]); // 배
      for (const s of [-1, 1]) {
        tube([[s * 0.22, y + 0.52, -0.05], [s * 0.3, y + 0.75, -0.05], [s * 0.36, y + 0.98, -0.05]], 0.05, horn); // 뿔
        tube([[s * 0.29, y + 0.72, -0.05], [s * 0.44, y + 0.8, -0.05]], 0.04, horn);
        tube([[s * 0.33, y + 0.88, -0.05], [s * 0.47, y + 0.97, -0.05]], 0.04, horn);
        add(ball(0.15), fur, [s * 0.52, y + 0.42, -0.04], [1.2, 0.6, 0.35], [0, 0, s * 0.5]); // 사슴 귀
        add(ball(0.1), 0xdcae8a, [s * 0.54, y + 0.43, 0], [1.1, 0.5, 0.2], [0, 0, s * 0.5]);
      }
    },
  },
  bungeo: {
    look: { body: 0xd59a55 },
    wear: (k) => {
      const { add, ball } = k, crust = 0xd59a55, dark = 0xb47a3c, y = HEAD.y;
      hood(k, crust, 1.3);
      add(fin([[0.25, 0.3, 0.38, 0.32], [0.28, 0, 0.38, -0.32], [0.25, -0.3, 0, 0]], 0.08), crust, [0.72, y + 0.05, -0.08]); // 꼬리
      add(fin([[0.05, 0.28, 0.45, 0.16], [0.4, 0.05, 0.52, 0]], 0.07), crust, [-0.2, y + 0.5, -0.06], [1, 1, 1], [0, 0, -0.08]); // 등지느러미
      add(ball(0.07), dark, [-0.52, y + 0.26, 0.33], [1, 1, 0.5]); // 붕어 눈
      add(new THREE.TorusGeometry(0.09, 0.018, 8, 24), crust, [-0.52, y + 0.26, 0.34], [1, 1, 1], [0, -0.5, 0]);
      add(ball(0.08), crust, [-0.8, y + 0.05, 0.08], [0.8, 1, 0.9]); // 입
      add(ball(0.07), crust, [-0.8, y - 0.07, 0.08], [0.8, 1, 0.9]);
      for (const [x, h] of [[0.15, 0.5], [0.35, 0.42], [0.5, 0.25], [0.3, 0.6], [0.5, 0.5]]) { // 비늘: 후드 표면의 반원
        const R = 0.62, z = Math.sqrt(Math.max(1e-4, R * R - x * x - h * h)) * 0.95 - 0.05;
        const p = new THREE.Vector3(x * 1.3, y + 0.05 + h, z);
        const o = add(new THREE.TorusGeometry(0.09, 0.015, 8, 20, Math.PI), dark, p.toArray() as Vec);
        o.lookAt(p.clone().add(new THREE.Vector3(x * 1.3, h, z + 0.05).normalize()));
        o.rotateZ(Math.PI);
      }
    },
  },
};

/** face: 사진 얼굴 텍스처(#110). 있으면 눈 · 코 · 볼 · 앞머리 대신 머리 앞면에 사진을 입혀요. 텍스처는 부르는 쪽이 정리해요 */
export function buildMilo(outfit: MiloOutfit, face: THREE.Texture | null = null): THREE.Group {
  const g = new THREE.Group(), k = kit(g), o = OUTFITS[outfit];
  base(k, o.look, face);
  o.wear(k);
  return g;
}

/** 다 쓴 마일로의 도형 · 재질 정리 */
export function disposeMilo(g: THREE.Object3D) {
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
  });
}
