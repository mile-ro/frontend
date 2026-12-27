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
type Look = { body: number; nose?: number; cheek?: boolean | "flat" };
const SKIN = 0xf6c8aa, HAIR = 0x8a5a3c, WHITE = 0xf8f4ec, RED = 0xd23f3a, GREEN = 0x3f9353;
const HEAD = new THREE.Vector3(0, 1.06, 0), HR = 0.5; // 머리 중심 · 반지름

const clay = (color: number, roughness = 0.62) => new THREE.MeshStandardMaterial({ color, roughness });

function kit(g: THREE.Group, detail = 1) {
  const add = (geo: THREE.BufferGeometry, m: number | THREE.Material, p: Vec = [0, 0, 0], s: Vec = [1, 1, 1], r: Vec = [0, 0, 0]) => {
    const o = new THREE.Mesh(geo, typeof m === "number" ? clay(m) : m);
    o.position.set(...p); o.scale.set(...s); o.rotation.set(...r); o.castShadow = true;
    g.add(o);
    return o;
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, Math.round(40 * detail), Math.round(28 * detail));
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
  return { add, ball, tube, onHead, group: g };
}
type Kit = ReturnType<typeof kit>;

/** 사진 얼굴(#110): 얼굴 텍스처와, 사진에서 뽑은 피부색(머리 · 귀 · 손을 이 색으로 맞춰 경계를 숨겨요) */
export type MiloFace = { map: THREE.Texture; skin: number };

function base({ add, ball, onHead }: Kit, look: Look, face: MiloFace | null) {
  const skin = clay(face?.skin ?? SKIN);
  skin.userData.skin = true; // tintSkin 이 찾는 표시
  // 몸통: 아래가 넓고 둥근 종
  const body: [number, number][] = [[0, 0], [0.36, 0], [0.44, 0.06], [0.47, 0.2], [0.45, 0.38], [0.38, 0.52], [0.24, 0.6], [0, 0.62]];
  add(new THREE.LatheGeometry(body.map(([x, y]) => new THREE.Vector2(x, y)), 48), look.body);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.12, 0.16, 10, 20), look.body, [s * 0.42, 0.34, 0.02], [1, 1, 1], [0, 0, s * 0.5]); // 소매
    add(ball(0.13), skin, [s * 0.5, 0.18, 0.06]); // 손
    const ear = new THREE.ConeGeometry(0.19, 0.5, 32).translate(0, 0.25, 0);
    add(ear, skin, [s * 0.44, HEAD.y + 0.02, -0.04], [1, 1, 0.6], [0, -s * 0.15, -s * 0.95]);
    add(ear, 0xefb9a4, [s * 0.47, HEAD.y + 0.03, 0.02], [0.6, 0.78, 0.4], [0, -s * 0.15, -s * 0.95]); // 귀 안쪽
    if (face) continue; // 사진 얼굴이면 눈 · 볼은 사진이 대신해요
    add(ball(0.055), clay(0x141110, 0.25), onHead(s * 0.18, HEAD.y - 0.02, -0.015), [1, 1.1, 0.7]); // 눈
    if (look.cheek === "flat") { // 납작한 가로 타원 볼터치(프리소마 요정): 머리 곡면 방향으로 붙여요
      const pt = onHead(s * 0.27, HEAD.y - 0.155), n = new THREE.Vector3(pt[0] / (HR * 1.04) ** 2, (pt[1] - HEAD.y) / (HR * 0.98) ** 2, pt[2] / (HR * 0.95) ** 2).normalize();
      const o = add(new THREE.SphereGeometry(0.06, 40, 20), cheekMaterial(), pt, [1.45, 0.82, 0.14]);
      o.lookAt(new THREE.Vector3(...pt).add(n)); o.castShadow = false;
    } else if (look.cheek) add(ball(0.08), clay(0xf3a69b, 0.9), onHead(s * 0.27, HEAD.y - 0.15, -0.045), [1, 0.7, 0.3]);
  }
  const head = add(ball(HR), skin, HEAD.toArray() as Vec, [1.04, 0.98, 0.95]);
  if (face) return photoFace(add, head, face.map);
  add(ball(0.085), look.nose ?? 0xf3c0a7, onHead(0, HEAD.y - 0.12, -0.02), [1, 0.95, 1.05]);
  // 앞머리: 이마 위로 두 갈래
  for (const [x, dy, rz] of [[-0.11, 0.21, -0.35], [0.12, 0.2, 0.4]]) add(ball(0.14), HAIR, onHead(x, HEAD.y + dy, -0.07), [1.2, 0.62, 0.55], [-0.45, 0, rz]);
}

/**
 * 얼굴 자리: 가로로 조금 긴 타원(가로 FACE_W · 세로 FACE_H). 사진 얼굴 데칼 · 탈 모자 구멍이 모두 이 크기예요.
 * 사진을 자를 때도 같은 비율(FACE_ASPECT)로 잘라야 늘어나지 않아요
 */
export const FACE_W = 0.78, FACE_H = 0.64, FACE_ASPECT = FACE_W / FACE_H;
const FACE_Y = HEAD.y - 0.01; // 머리 정면 가운데. 더 내리면 아래가 턱 밑으로 말려 들어가 눌리고 어두워져요

/**
 * 사진 얼굴 (#110): 머리 앞면에 정면에서 비춘 데칼(DecalGeometry)로 붙여요. 머리 곡면을 그대로 따라서 돌려 보면 얼굴이 머리와 같이 휘어요.
 * 가장자리는 텍스처에서 흐리게 하고 머리 피부색을 사진에 맞춰서, 붙인 티 없이 이어지게 해요. 조명도 머리와 똑같이 받아요
 */
function photoFace(add: Kit["add"], head: THREE.Mesh, map: THREE.Texture) {
  head.updateMatrixWorld(true); // 아직 부모가 없어서 그룹 기준 좌표예요
  const geo = new DecalGeometry(head, new THREE.Vector3(0, FACE_Y, HR * 0.8), new THREE.Euler(), new THREE.Vector3(FACE_W, FACE_H, 0.5));
  const m = new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: 0.62, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.2,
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

/**
 * 얼굴만 뚫린 탈 모자(눈사람 · 루돌프 · 붕어빵). 모두 같은 모양이라 얼굴 구멍이 똑같은 타원(FACE_W × FACE_H 를 살짝 덮는 크기)이에요.
 * 탈마다 다른 모양(뿔 · 지느러미 · 모자)은 바깥에 따로 붙여요
 */
const HOOD_R = 0.62, HOOD_SX = 1.15;
function hood({ add }: Kit, color: number) {
  const m = clay(color); m.side = THREE.DoubleSide;
  const open = 0.7, R = HOOD_R, sx = HOOD_SX, tilt = 0.12; // 앞 구멍 크기 · 살짝 아래를 보게
  add(new THREE.SphereGeometry(R, 64, 40, 0, Math.PI * 2, open, Math.PI - open), m, [0, HEAD.y + 0.05, -0.05], [sx, 1, 0.95], [Math.PI / 2 - tilt, 0, 0]);
  const rz = R * Math.cos(open) * 0.95;
  add(new THREE.TorusGeometry(R * Math.sin(open), 0.055, 20, 64), m, [0, HEAD.y + 0.05 - rz * Math.sin(tilt), -0.05 + rz * Math.cos(tilt)], [sx * 0.98, 1, 1], [-tilt, 0, 0]);
}

/** 턱 밑 구름 모양 산타 수염: 얼굴 아래 테두리를 따라 몽글몽글한 공을 두 줄로(사진 얼굴의 턱 끝도 살짝 덮어요) */
function beard({ add, ball }: Kit) {
  const fluff = clay(WHITE, 0.95);
  const puff = (x: number, dy: number, r: number, z: number) => add(ball(r), fluff, [x, FACE_Y + dy, z], [1, 0.85, 0.75]);
  for (const [x, dy, r] of [
    [-0.44, -0.06, 0.085], [0.44, -0.06, 0.085], // 구레나룻: 귀 밑에서 볼을 따라 내려와요
    [-0.4, -0.16, 0.095], [-0.32, -0.26, 0.11], [-0.2, -0.34, 0.12], [-0.07, -0.38, 0.125],
    [0.07, -0.38, 0.125], [0.2, -0.34, 0.12], [0.32, -0.26, 0.11], [0.4, -0.16, 0.095],
  ]) {
    puff(x, dy, r, Math.sqrt(Math.max(0, 0.23 - x * x)) * 0.62 + 0.12);
  }
  for (const [x, dy, r] of [[-0.18, -0.47, 0.105], [0, -0.51, 0.115], [0.18, -0.47, 0.105]]) puff(x, dy, r, 0.36);
}

/** 평평한 판(꼬리 · 지느러미): 0,0 에서 시작하는 2차 곡선들 */
function fin(curves: [number, number, number, number][], depth: number) {
  const s = new THREE.Shape(); s.moveTo(0, 0);
  for (const [a, b, c, d] of curves) s.quadraticCurveTo(a, b, c, d);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16 });
}

type Outfit = { look: Look; wear: (k: Kit) => void };
const ELF_GREEN = 0x4f9e5c;
/**
 * 프리소마 볼터치 · 왕관 재질. userData.layer 로 표시해 두면, 여러 벌을 꼭짓점 색 도형으로 합치는 쪽(presoma cast)이
 * 이 층만 떼어 같은 함수로 만든 재질로 그려요. 값은 여기서만 고쳐요
 */
export function cheekMaterial() {
  const m = clay(0xf3a69b, 0.9);
  m.polygonOffset = true; m.polygonOffsetFactor = -2; // 머리 곡면에 붙여도 깜빡이지 않게
  m.userData.layer = "decal";
  return m;
}
export function crownMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xf5c040, roughness: 0.35, metalness: 0.1, emissive: 0x5a3a00, emissiveIntensity: 0.25, side: THREE.DoubleSide });
  m.userData.layer = "gold";
  return m;
}

/** 프리소마 팀 요정: 볼터치는 모두, 팀장은 모자에 왕관 */
export type MiloTeam = { leader: boolean };
/** 요정만 옷 · 모자 색을 바꿀 수 있어요(프리소마 부스 색, #219) */
const elf = (color: number, team: MiloTeam | null = null): Outfit => ({
  look: { body: color, cheek: team ? "flat" : undefined },
  wear: (k) => { santaHat(k, color, WHITE); if (team?.leader) crown(k); },
});

/** 팀장 왕관: 모자 아래쪽을 두른 금 띠 하나의 윗변이 그대로 뾰족 5개로 올라가요(끝에 작은 구슬, 아래에 얇은 테두리). santaHat 과 같은 모양 식을 써요 */
function crown({ add, ball }: Kit) {
  const BY = HEAD.y + 0.34, H = 0.95, t = 0.16;
  const r0 = 0.5 * (1 - t) * (1 + 0.25 * Math.sin(Math.PI * t) * (1 - t)) + 0.025, y0 = BY + 0.05 + t * H - 0.3 * t ** 2.4, x0 = 0.5 * t ** 2.2;
  const gold = crownMaterial();
  const low = 0.08, peak = 0.16, h = low + peak, N = 5;
  const band = new THREE.CylinderGeometry(r0, r0 + 0.012, h, 120, 1, true), pos = band.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0) continue;
    const f = ((Math.atan2(pos.getX(i), pos.getZ(i)) * N) / (Math.PI * 2) + 0.5) % 1;
    pos.setY(i, -h / 2 + low + peak * (1 - Math.abs(((f + 1) % 1) * 2 - 1)) ** 1.15);
  }
  band.computeVertexNormals();
  add(band, gold, [x0, y0 + h / 2 - 0.04, 0], [1, 1, 0.92]);
  add(new THREE.TorusGeometry(r0 + 0.012, 0.018, 10, 64), gold, [x0, y0 - 0.04, 0], [1, 0.92, 1], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    add(ball(0.032), gold, [x0 + Math.sin(th) * r0, y0 - 0.04 + h + 0.012, Math.cos(th) * r0 * 0.92]);
  }
}

const OUTFITS: Record<MiloOutfit, Outfit> = {
  santa: { look: { body: 0xd9453f }, wear: (k) => { santaHat(k, 0xd9453f, WHITE); beard(k); } },
  elf: elf(ELF_GREEN),
  snowman: {
    look: { body: 0xf6f3ee },
    wear: (k) => {
      const { add, ball } = k, y = HEAD.y, coal = clay(0x2a2523, 0.4);
      // 눈사람 탈 모자: 하얀 눈덩이 후드 + 작은 검은 실크해트(빨간 띠 · 호랑가시 잎과 열매)
      hood(k, 0xf6f3ee);
      const hat = new THREE.Group();
      const hk = kit(hat);
      hk.add(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 40), coal, [0, 0, 0]); // 챙
      hk.add(new THREE.CylinderGeometry(0.19, 0.21, 0.3, 40), coal, [0, 0.16, 0]);
      hk.add(new THREE.CylinderGeometry(0.212, 0.212, 0.07, 40), RED, [0, 0.06, 0]);
      for (const s of [-1, 1]) hk.add(ball(0.06), GREEN, [0.12 + s * 0.06, 0.08, 0.17], [1.3, 0.5, 0.4], [0, 0, s * 0.5]);
      hk.add(ball(0.035), RED, [0.12, 0.1, 0.2]);
      hat.position.set(0.08, y + 0.64, -0.06); hat.rotation.set(-0.12, 0, -0.18);
      k.group.add(hat);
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
      hood(k, crust);
      add(fin([[0.25, 0.3, 0.38, 0.32], [0.28, 0, 0.38, -0.32], [0.25, -0.3, 0, 0]], 0.08), crust, [0.66, y + 0.05, -0.08]); // 꼬리
      add(fin([[0.05, 0.28, 0.45, 0.16], [0.4, 0.05, 0.52, 0]], 0.07), crust, [-0.2, y + 0.5, -0.06], [1, 1, 1], [0, 0, -0.08]); // 등지느러미
      add(ball(0.07), dark, [-0.52, y + 0.24, 0.35], [1, 1, 0.5]); // 붕어 눈 (얼굴 구멍 왼쪽 위)
      add(new THREE.TorusGeometry(0.09, 0.018, 8, 24), crust, [-0.52, y + 0.24, 0.36], [1, 1, 1], [0, -0.5, 0]);
      add(ball(0.08), crust, [-0.72, y + 0.05, 0.08], [0.8, 1, 0.9]); // 입
      add(ball(0.07), crust, [-0.72, y - 0.07, 0.08], [0.8, 1, 0.9]);
      for (const [x, h] of [[0.15, 0.5], [0.35, 0.42], [0.5, 0.25], [0.3, 0.6], [0.5, 0.5]]) { // 비늘: 후드 표면의 반원
        const R = HOOD_R, z = Math.sqrt(Math.max(1e-4, R * R - x * x - h * h)) * 0.95 - 0.05;
        const p = new THREE.Vector3(x * HOOD_SX, y + 0.05 + h, z);
        const o = add(new THREE.TorusGeometry(0.09, 0.015, 8, 20, Math.PI), dark, p.toArray() as Vec);
        o.lookAt(p.clone().add(new THREE.Vector3(x * HOOD_SX, h, z + 0.05).normalize()));
        o.rotateZ(Math.PI);
      }
    },
  },
};

/**
 * face: 사진 얼굴(#110). 있으면 눈 · 코 · 볼 · 앞머리 대신 머리 앞면에 사진을 입혀요. 텍스처는 부르는 쪽이 정리해요.
 * elfColor: 요정 옷 · 모자 색(다른 옷에는 안 써요). detail: 공 분할 배율(여러 명을 작게 그릴 땐 낮춰요). team: 프리소마 팀 요정(볼터치 · 팀장 왕관)
 */
export function buildMilo(outfit: MiloOutfit, face: MiloFace | null = null, elfColor = ELF_GREEN, detail = 1, team: MiloTeam | null = null): THREE.Group {
  const g = new THREE.Group(), k = kit(g, detail), o = outfit === "elf" ? elf(elfColor, team) : OUTFITS[outfit];
  base(k, o.look, face);
  o.wear(k);
  return g;
}

/** 피부색만 바꿔요(얼굴 사진을 옮길 때마다 다시 만들지 않게). null = 원래 피부 */
export function tintSkin(g: THREE.Object3D, color: number | null) {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.userData.skin) o.material.color.setHex(color ?? SKIN);
  });
}

/** 다 쓴 마일로의 도형 · 재질 정리 */
export function disposeMilo(g: THREE.Object3D) {
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
  });
}
