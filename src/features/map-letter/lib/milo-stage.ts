import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MILO_HEIGHT, buildMilo, disposeMilo, tintSkin, type MiloOutfit } from "@/seasons/christmas/milo-3d";

/**
 * 편지 쓰기 3D 무대 (#102 → #106): 밤하늘에 떠 있는 눈섬 위 마일로. 편지 쓰기 내내 이 무대 하나를 유지하고 카메라 · 연출만 바꿔요.
 * - pick(오브제 담기): 섬 둘레를 천천히 돌고, 끌어 돌리기 · 두 손가락 당기기
 * - name(닉네임) · seal(전달): 마일로에게 다가가 머리 위 이름표 자리(--anchor-x/y)를 알려요
 * - place(위치): 머리 위에 3D 위치 핀. 검색 · 현재 위치 · 지역 고르기에 맞춰 반응해요(PinMood · dropPin)
 * - face(사진 얼굴 맞추기, #110): 얼굴에 바짝 다가가요
 * - write(편지 쓰기): 마일로가 화면 위에서 편지지 너머로 내다봐요
 * - seal: 앞에 3D 봉투. 꾹 누르면 차오르고(charge), 보내면 마일로에게 날아가 안기고 마일로가 폴짝 뛰어요(send)
 * 모션 줄이기면 돌기 · 카메라 이동 · 튀기 · 눈 없이 바로 보여요. WebGL 을 못 쓰면 null(화면은 2D 그림)
 * three 는 이 파일을 import() 할 때만 받아요(첫 화면 번들에 안 들어가요)
 */
export type StageShot = "pick" | "name" | "face" | "place" | "write" | "seal";
export type PinMood = "idle" | "search" | "locating" | "set";
export type MiloStage = {
  setOutfit: (o: MiloOutfit) => void;
  /** 사진 얼굴(#110)과 사진에서 뽑은 피부색. 같은 캔버스를 다시 넘기면 텍스처 · 피부색만 바꿔요(끌어 옮기는 동안). null = 원래 얼굴 */
  setFace: (face: { canvas: HTMLCanvasElement; skin: number } | null) => void;
  setShot: (s: StageShot) => void;
  setPin: (m: PinMood | null) => void; // null = 핀 숨김
  dropPin: () => void; // 지역을 골랐을 때: 핀이 떨어져 꽂히고 마일로가 폴짝
  hop: (small?: boolean) => void;
  charge: (p: number) => void; // 봉투 누르는 정도 0~1
  send: () => Promise<void>; // 봉투가 마일로에게 날아가고, 마일로가 받고 뛰면 끝나요
  resetEnvelope: () => void;
  dispose: () => void;
};

/** 카메라 자리: 바라보는 점 · 거리 · 올려다보는 각 · 화면에서 장면을 얼마나 내릴지(lift, 화면 높이 비율) · 따라갈 점 */
type Shot = { target: THREE.Vector3; dist: number; elev: number; lift: number; anchor: "head" | "pin" | null };
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SHOTS: Record<StageShot, Shot> = {
  pick: { target: v3(0, -0.2, 0), dist: 15.7, elev: 0.3, lift: 0, anchor: null },
  name: { target: v3(0, 1, 0), dist: 12, elev: 0.14, lift: 0, anchor: "head" },
  face: { target: v3(0, 1.05, 0), dist: 9.6, elev: 0.08, lift: -0.1, anchor: null }, // 얼굴 맞추기(#110): 얼굴을 크게, 아래 사진 칸 위로
  place: { target: v3(0, 1.75, 0), dist: 18.7, elev: 0.2, lift: -0.095, anchor: "pin" },
  write: { target: v3(0, 0.98, 0), dist: 15, elev: 0.06, lift: -0.34, anchor: null },
  seal: { target: v3(0, 1, 0), dist: 12, elev: 0.14, lift: 0, anchor: "head" },
};

const HEIGHT = 1.5; // 섬 위 마일로 키 (섬 지름 6 기준)
const SPAWN_S = 0.9, SPARK_S = 1.2, MOVE_S = 1.1, FLY_S = 0.75, HOP_S = 0.42;
const easeOutBack = (t: number) => 1 + 3.2 * (t - 1) ** 3 + 2.2 * (t - 1) ** 2;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutBounce = (t: number) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

export function createMiloStage(canvas: HTMLCanvasElement, { reducedMotion, shot: firstShot, anchorEl, onReady }: {
  reducedMotion: boolean;
  shot: StageShot;
  anchorEl: HTMLElement; // 이름표 · 핀 자리를 CSS 변수(--anchor-x/y)로 적어 줄 곳
  onReady: () => void;
}): MiloStage | null {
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
  scene.fog = new THREE.Fog(0x0c2234, 14, 30);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 4.5, 15);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.2, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 7; controls.maxDistance = 20;
  controls.minPolarAngle = 0.6; controls.maxPolarAngle = 1.45;
  controls.autoRotateSpeed = 0.6;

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

  // 퍼지는 고리(현재 위치 찾기 · 핀 꽂힘 · 봉투 받기): 섬 위에서 커지며 사라져요
  const ringGeo = new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);
  const rings = new THREE.Group();
  island.add(rings);
  const ripple = (color = 0xffc95c) => {
    if (reducedMotion) return;
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
    m.position.y = 0.02; m.userData.life = 0;
    rings.add(m);
  };

  // 내리는 눈
  const N = 400, fp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { fp[i * 3] = (Math.random() - 0.5) * 16; fp[i * 3 + 1] = Math.random() * 10 - 2; fp[i * 3 + 2] = (Math.random() - 0.5) * 16; }
  const flakes = new THREE.BufferGeometry();
  flakes.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  const flakeMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.8 });
  scene.add(new THREE.Points(flakes, flakeMat));

  // 반짝이: 등장 · 핀 꽂힘 · 봉투 받기
  const sparks = new THREE.Group();
  scene.add(sparks);
  const sparkGeo = new THREE.OctahedronGeometry(0.05);
  const burst = (at: THREE.Vector3, n = 24, power = 1) => {
    if (reducedMotion) return;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: i % 3 ? 0xf2c063 : 0xffffff, transparent: true }));
      const a = (i / n) * Math.PI * 2;
      s.userData = { v: new THREE.Vector3(Math.cos(a) * 1.6 * power, (1.5 + Math.random() * 1.5) * power, Math.sin(a) * 1.6 * power), life: 0 };
      s.position.copy(at);
      sparks.add(s);
    }
  };

  // 마일로
  const holder = new THREE.Group(); // 등장 크기 · 높이 · 뛰기
  scene.add(holder);
  let milo: THREE.Group | null = null;
  let headTop = HEIGHT; // 모자 · 뿔 끝 높이 (이름표 · 핀 자리)
  let spawnT = -1;
  let outfit: MiloOutfit | null = null, face: THREE.CanvasTexture | null = null, skin = 0;
  const dress = () => {
    if (!outfit) return;
    if (milo) { holder.remove(milo); disposeMilo(milo); }
    milo = buildMilo(outfit, face && { map: face, skin });
    milo.scale.setScalar(HEIGHT / MILO_HEIGHT);
    milo.updateMatrixWorld(true);
    headTop = new THREE.Box3().setFromObject(milo).max.y;
    holder.add(milo);
  };
  const setOutfit = (o: MiloOutfit) => {
    outfit = o;
    dress();
    if (reducedMotion) { glowMat.opacity = 0.35; return; }
    spawnT = 0; holder.scale.setScalar(0.001); glowMat.opacity = 0;
  };

  // 뛰기: hops 번 폴짝. small 이면 고개 끄덕이듯 살짝
  let hopT = -1, hops = 1, hopH = 0.45;
  const hop = (small = false) => {
    if (reducedMotion || spawnT >= 0) return;
    if (small && hopT >= 0) return; // 크게 뛰는 중이면 작은 끄덕임은 건너뛰어요
    hopT = 0; hops = small ? 1 : 2; hopH = small ? 0.07 : 0.42;
  };
  const hopOffset = (dt: number) => {
    if (hopT < 0) return { y: 0, squash: 1 };
    hopT += dt / (hopH < 0.1 ? 0.22 : HOP_S);
    if (hopT >= hops) { hopT = -1; return { y: 0, squash: 1 }; }
    const k = hopT % 1, decay = hopT < 1 ? 1 : 0.6;
    return { y: Math.sin(Math.PI * k) * hopH * decay, squash: 1 + Math.sin(Math.PI * k) * 0.06 };
  };

  // 위치 핀: 빨간 머리 + 아래로 뾰족 + 흰 점 + 금색 고리
  const pin = new THREE.Group();
  const pinBody = new THREE.Group();
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xd23f3a, roughness: 0.35, emissive: 0x000000 });
  const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 24), pinMat);
  pinHead.position.y = 0.42;
  const pinTip = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.42, 32).rotateX(Math.PI), pinMat);
  pinTip.position.y = 0.17;
  const pinDot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
  pinDot.position.set(0, 0.44, 0.17); pinDot.scale.set(1, 1, 0.5);
  const pinRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2c063, transparent: true, opacity: 0 }));
  pinRing.position.y = 0.42;
  pinBody.add(pinHead, pinTip, pinDot, pinRing);
  pinBody.traverse((o) => { o.castShadow = true; });
  pin.add(pinBody);
  pin.scale.setScalar(0.001);
  scene.add(pin);
  let pinMood: PinMood | null = null, pinDropT = -1, ringT = 0;
  const setPin = (m: PinMood | null) => { pinMood = m; };
  const dropPin = () => {
    if (reducedMotion) return;
    pinDropT = 0;
  };

  // 봉투: 크림색 몸 + 접힌 덮개 + 빨간 밀랍 봉인. 카메라 앞 아래쪽에 떠 있어요
  const envelope = new THREE.Group();
  const paperMat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide });
  const tri = (pts: [number, number][], c: number, z: number) => {
    const s = new THREE.Shape(); s.moveTo(...pts[0]); pts.slice(1).forEach((p) => s.lineTo(...p)); s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), paperMat(c)); m.position.z = z; return m;
  };
  const envBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.03), paperMat(0xfff4e2));
  envelope.add(
    envBody,
    tri([[-0.45, 0.3], [-0.45, -0.3], [0.02, 0]], 0xf0dcb8, 0.017),
    tri([[0.45, 0.3], [0.45, -0.3], [-0.02, 0]], 0xf0dcb8, 0.018),
    tri([[-0.45, -0.3], [0.45, -0.3], [0, 0.04]], 0xe8d0a8, 0.019),
    tri([[-0.45, 0.3], [0.45, 0.3], [0, -0.06]], 0xfff8ec, 0.021),
  );
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.03, 28).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8322f, roughness: 0.45 }));
  seal.position.set(0, -0.05, 0.035);
  const sealRim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 32), new THREE.MeshStandardMaterial({ color: 0xf2c063, roughness: 0.3, metalness: 0.4 }));
  sealRim.position.set(0, -0.05, 0.052);
  envelope.add(seal, sealRim);
  const envGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc95c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const envGlow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), envGlowMat);
  envGlow.position.z = -0.03;
  envelope.add(envGlow);
  envelope.traverse((o) => { o.castShadow = true; });
  envelope.scale.setScalar(0.001);
  scene.add(envelope);
  let envCharge = 0, flyT = -1, held = false, flyFrom = new THREE.Vector3(), flyDone: (() => void) | null = null, settleT = -1;
  const envRest = new THREE.Vector3();
  const restPoint = (out: THREE.Vector3) => { // 카메라 앞 3.5, 화면 아래쪽(NDC y -0.6 = 화면 높이 80%, SealStep 봉투 버튼 자리)
    const dir = new THREE.Vector3(0, -0.6, 0.5).unproject(camera).sub(camera.position).normalize();
    return out.copy(camera.position).addScaledVector(dir, 3.5);
  };
  const chest = () => new THREE.Vector3(0, holder.position.y + 0.5 * holder.scale.y, 0.6);

  // 카메라: 지금 자리 → 다음 자리로 부드럽게(구면 좌표로). pick 에 도착하면 끌어 돌리기를 다시 켜요
  type Cam = { target: THREE.Vector3; dist: number; elev: number; az: number; lift: number };
  let shot: StageShot = firstShot;
  const camNow: Cam = { target: SHOTS[firstShot].target.clone(), dist: SHOTS[firstShot].dist, elev: SHOTS[firstShot].elev, az: 0, lift: SHOTS[firstShot].lift };
  let camFrom: Cam = { ...camNow, target: camNow.target.clone() };
  let moveT = -1;
  const readCam = (): Cam => {
    const off = camera.position.clone().sub(controls.target);
    const dist = off.length();
    return { target: controls.target.clone(), dist, elev: Math.asin(off.y / dist), az: Math.atan2(off.x, off.z), lift: camNow.lift };
  };
  const placeCam = (c: Cam) => {
    const flat = Math.cos(c.elev) * c.dist;
    camera.position.set(c.target.x + Math.sin(c.az) * flat, c.target.y + Math.sin(c.elev) * c.dist, c.target.z + Math.cos(c.az) * flat);
    camera.lookAt(c.target);
  };
  const usingControls = () => shot === "pick" && moveT < 0;
  const setShot = (s: StageShot) => {
    if (s === shot) return;
    camFrom = usingControls() ? readCam() : { ...camNow, target: camNow.target.clone() };
    shot = s;
    controls.enabled = false; controls.autoRotate = false;
    canvas.style.pointerEvents = s === "pick" ? "" : "none"; // 끌어 돌리기는 오브제 담기에서만
    if (s !== "place") pinMood = null;
    if (s !== "seal" && !held) { envCharge = 0; flyT = -1; }
    moveT = reducedMotion ? 1 : 0;
  };
  if (firstShot === "pick") {
    controls.autoRotate = !reducedMotion;
  } else {
    controls.enabled = false;
    canvas.style.pointerEvents = "none";
    placeCam(camNow);
  }

  let w = 0, h = 0, left = 0, topPx = 0;
  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    w = clientWidth; h = clientHeight;
    const r = canvas.getBoundingClientRect();
    left = r.left; topPx = r.top;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  window.addEventListener("resize", resize);
  resize();

  // 이름표 · 핀 자리를 화면 좌표로: anchorEl 의 --anchor-x/y (px, 화면 기준). 0.5px 넘게 움직였을 때만 적어요
  let lastX = NaN, lastY = NaN;
  const anchorPoint = new THREE.Vector3();
  const writeAnchor = () => {
    const kind = SHOTS[shot].anchor;
    if (!kind || !w) return;
    if (kind === "head") anchorPoint.set(0, holder.position.y + (headTop + 0.06) * holder.scale.y, 0);
    else anchorPoint.set(pin.position.x, pin.position.y + 0.72 * pin.scale.y, pin.position.z);
    anchorPoint.project(camera);
    const x = left + ((anchorPoint.x + 1) / 2) * w, y = topPx + ((1 - anchorPoint.y) / 2) * h;
    if (Math.abs(x - lastX) < 0.5 && Math.abs(y - lastY) < 0.5) return;
    lastX = x; lastY = y;
    anchorEl.style.setProperty("--anchor-x", `${x.toFixed(1)}px`);
    anchorEl.style.setProperty("--anchor-y", `${y.toFixed(1)}px`);
  };

  const timer = new THREE.Timer(); // r183 부터 Clock 대신 Timer
  timer.connect(document); // 탭이 가려졌다 돌아와도 한 번에 크게 뛰지 않게
  let first = true;
  const tmp = new THREE.Vector3();
  renderer.setAnimationLoop((now) => {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.1), t = timer.getElapsed();
    if (!reducedMotion) island.position.y = Math.sin(t * 0.8) * 0.08; // 섬이 둥실

    // 마일로: 등장(위에서 떨어지며 커지고 → 탄성 착지 → 반짝이 + 발밑 빛) · 뛰기 · 가볍게 통통
    const jump = hopOffset(dt);
    if (spawnT >= 0) {
      spawnT += dt / SPAWN_S;
      const k = Math.min(spawnT, 1);
      holder.scale.setScalar(Math.max(easeOutBack(k), 0.001));
      holder.position.y = island.position.y + (1 - k) * 2.5;
      glowMat.opacity = 0.35 * k;
      if (spawnT >= 1) { spawnT = -1; burst(v3(0, island.position.y + 0.3, 0)); }
    } else {
      holder.scale.set(1 / Math.sqrt(jump.squash), jump.squash, 1 / Math.sqrt(jump.squash));
      holder.position.y = island.position.y + jump.y + (reducedMotion || jump.y ? 0 : Math.abs(Math.sin(t * 2)) * 0.04);
    }

    // 카메라
    if (moveT >= 0) {
      moveT = Math.min(moveT + dt / MOVE_S, 1);
      const k = easeInOut(moveT), to = SHOTS[shot];
      let daz = (to === SHOTS.pick ? camFrom.az : 0) - camFrom.az;
      daz = Math.atan2(Math.sin(daz), Math.cos(daz)); // 가까운 쪽으로 돌아요
      camNow.target.lerpVectors(camFrom.target, to.target, k);
      camNow.dist = camFrom.dist + (to.dist - camFrom.dist) * k;
      camNow.elev = camFrom.elev + (to.elev - camFrom.elev) * k;
      camNow.az = camFrom.az + daz * k;
      camNow.lift = camFrom.lift + (to.lift - camFrom.lift) * k;
      placeCam(camNow);
      if (moveT >= 1) {
        moveT = -1;
        if (shot === "pick") { controls.target.copy(camNow.target); controls.enabled = true; controls.autoRotate = !reducedMotion; }
      }
    } else if (shot === "pick") {
      controls.update();
    } else {
      placeCam({ ...camNow, az: camNow.az + (reducedMotion ? 0 : Math.sin(t * 0.35) * 0.07) }); // 살짝 숨 쉬듯 흔들려요
    }
    if (camNow.lift) camera.setViewOffset(w || 1, h || 1, 0, -camNow.lift * h, w || 1, h || 1);
    else camera.clearViewOffset();

    // 핀: 머리 위에 떠서 기분(mood)에 맞춰 움직여요
    const showPin = shot === "place" && pinMood !== null;
    pin.scale.setScalar(THREE.MathUtils.damp(pin.scale.x, showPin ? 1 : 0.001, 10, dt));
    let pinY = holder.position.y + headTop + 0.55;
    const still = reducedMotion ? 0 : 1;
    if (pinDropT >= 0) {
      pinDropT += dt / 0.7;
      const k = Math.min(pinDropT, 1);
      pinY += (1 - easeOutBounce(k)) * 1.4;
      if (pinDropT >= 1) { pinDropT = -1; ripple(); burst(v3(0, pinY + 0.3, 0), 16, 0.7); hop(); }
    }
    const spin = pinMood === "locating" ? 9 : pinMood === "search" ? 0.6 : 1.1;
    pinBody.rotation.y += dt * spin * still;
    pinBody.rotation.z = pinMood === "search" ? Math.sin(t * 7) * 0.32 * still : THREE.MathUtils.damp(pinBody.rotation.z, 0, 8, dt);
    pin.position.set(0, pinY + Math.sin(t * (pinMood === "search" ? 5 : 2.2)) * 0.06 * still, 0);
    pinMat.emissive.setHex(pinMood === "set" ? 0x401010 : 0x000000);
    const ringOn = pinMood === "set" ? 0.9 : pinMood === "locating" ? 0.5 + Math.sin(t * 10) * 0.4 : 0;
    pinRing.material.opacity = THREE.MathUtils.damp(pinRing.material.opacity, ringOn, 8, dt);
    if (pinMood === "locating" && showPin) {
      ringT += dt;
      if (ringT > 0.45) { ringT = 0; ripple(0x7fd29a); }
    }
    for (const r of [...rings.children] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]) {
      r.userData.life += dt / 1.1;
      const k = r.userData.life;
      r.scale.setScalar(0.4 + k * 2.2);
      r.material.opacity = 0.7 * (1 - k);
      if (k >= 1) { rings.remove(r); r.material.dispose(); }
    }

    // 봉투
    const showEnv = shot === "seal" || held || flyT >= 0;
    envelope.scale.setScalar(THREE.MathUtils.damp(envelope.scale.x, showEnv ? (held ? 0.22 : 0.5 * (1 + envCharge * 0.1)) : 0.001, 12, dt));
    restPoint(envRest);
    if (flyT >= 0) { // 마일로 가슴께로 포물선을 그리며 날아가요
      flyT = Math.min(flyT + dt / FLY_S, 1);
      const k = easeInOut(flyT), to = chest();
      envelope.position.lerpVectors(flyFrom, to, k);
      envelope.position.y += Math.sin(Math.PI * k) * 0.8;
      envelope.scale.setScalar(0.5 - 0.28 * k);
      envelope.rotation.set(-0.3 * k, 0, Math.sin(Math.PI * k) * 0.6);
      if (flyT >= 1) {
        flyT = -1; held = true;
        ripple(); burst(tmp.copy(to).setY(to.y + 0.3), 28, 1.1); hop();
        glowMat.opacity = 0.7; settleT = 0;
      }
    } else if (held) { // 받은 봉투를 가슴에 안고 같이 뛰어요
      envelope.position.copy(chest());
      envelope.rotation.set(-0.15, 0, 0);
      if (settleT >= 0) {
        settleT += dt;
        if (settleT > hops * HOP_S + 0.25 || reducedMotion) { settleT = -1; flyDone?.(); flyDone = null; }
      }
    } else {
      envelope.position.copy(envRest).addScaledVector(camera.up, envCharge * 0.14);
      envelope.quaternion.copy(camera.quaternion);
      if (!reducedMotion) {
        envelope.rotateZ(Math.sin(t * 1.6) * 0.05 + (envCharge > 0 ? Math.sin(t * 38) * 0.05 * envCharge : 0));
        envelope.position.y += Math.sin(t * 2) * 0.02;
      }
    }
    envGlowMat.opacity = THREE.MathUtils.damp(envGlowMat.opacity, held ? 0 : envCharge * 0.32, 12, dt);
    if (!held && glowMat.opacity > 0.35 && spawnT < 0) glowMat.opacity = THREE.MathUtils.damp(glowMat.opacity, 0.35, 2, dt);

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
    renderer.render(scene, camera);
    writeAnchor();
    if (first) { first = false; onReady(); }
  });

  const setFace = (f: { canvas: HTMLCanvasElement; skin: number } | null) => {
    if (f) skin = f.skin;
    if (f && face?.image === f.canvas) {
      face.needsUpdate = true;
      if (milo) tintSkin(milo, skin);
      return;
    }
    face?.dispose();
    face = f ? new THREE.CanvasTexture(f.canvas) : null;
    if (face) { face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 4; }
    dress(); // 얼굴을 붙이거나 뗄 때만 다시 만들어요. 떨어지는 등장 없이 바로 바뀌어요
    hop(true);
  };

  return {
    setOutfit,
    setFace,
    setShot,
    setPin,
    dropPin,
    hop,
    charge: (p) => { if (flyT < 0 && !held) envCharge = Math.max(0, Math.min(p, 1)); },
    send: () => new Promise<void>((resolve) => {
      flyDone?.();
      envCharge = 0;
      if (reducedMotion) { held = true; settleT = 0; glowMat.opacity = 0.7; flyDone = resolve; return; }
      flyFrom = envelope.position.clone();
      flyT = 0; flyDone = resolve;
    }),
    resetEnvelope: () => {
      flyT = -1; held = false; settleT = -1; envCharge = 0;
      flyDone?.(); flyDone = null;
    },
    dispose: () => {
      renderer.setAnimationLoop(null);
      timer.dispose();
      ro.disconnect();
      window.removeEventListener("resize", resize);
      controls.dispose();
      flyDone?.();
      if (milo) disposeMilo(milo);
      face?.dispose();
      disposeMilo(island); disposeMilo(pin); disposeMilo(envelope);
      sparks.children.forEach((s) => ((s as THREE.Mesh).material as THREE.Material).dispose());
      sparkGeo.dispose(); ringGeo.dispose(); flakes.dispose(); flakeMat.dispose();
      renderer.dispose();
    },
  };
}
