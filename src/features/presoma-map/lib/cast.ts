import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { placeOf, seatOf, type Place, type PresomaActor, type Seat, type SeatCode } from "@/entities/presoma/model";
import { MILO_HEIGHT, buildMilo, cheekMaterial, crownMaterial, disposeMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";
import { ENVELOPE_SCALE, buildEnvelope, envelopeRestPoint } from "@/seasons/christmas/envelope-3d";

/**
 * 행사장 장면(PresomaScene)과 캐릭터 · 봉투(#219)의 경계.
 * 장면은 배경 · 카메라 · 라벨(캐릭터 이름표 포함) · 입력을, cast 는 캐릭터 · 봉투 메시와 움직임을 맡아요.
 */
export type CastState = {
  actors: PresomaActor[]; // 첫 sync 는 연출 없이, 그 뒤에 늘어난 자리는 떨어지며 등장
  focusSeat: SeatCode | null;
  envelope: "sealed" | "open" | null;
  shake: number; // 바뀌면 봉투가 떨어요
  deliverTo: { seat: SeatCode; nonce: number } | null; // nonce 가 바뀌면 봉투가 날아가요
};

export type Cast = {
  /** 장면을 만든 직후 한 번, 그 뒤 props 가 바뀔 때마다 */
  sync(state: CastState): void;
  /** 매 프레임. 카메라를 옮긴 뒤 · 그리기 전. dt · time 은 초 */
  update(dt: number, time: number): void;
  /** 누른 화면 좌표(NDC)의 캐릭터. 겹치면 누른 점과 화면상 중심이 가장 가까운 쪽. 없으면 null(장면이 장소를 골라요) */
  pick(ndc: THREE.Vector2): SeatCode | null;
  /** 지금 발 위치(카메라가 따라가요) · 머리 위 이름표 자리. 그 자리에 캐릭터가 없으면 false */
  position(seat: SeatCode, out: THREE.Vector3): boolean;
  head(seat: SeatCode, out: THREE.Vector3): boolean;
  /** 장면에서 뺀 뒤 자기가 만든 geometry · material · texture 를 버려요 */
  dispose(): void;
};

const HEIGHT = 1.3; // 캐릭터 키(장면 좌표)
const U = HEIGHT / 0.36; // island.ts 는 키 .36 기준이라 걷기 · 뛰기 거리에 이 배율을 곱해요
const WALK_SPEED = 0.14 * U, ROAM = 0.5 * U, SPACE = 1.3;
const FLIGHT_S = 0.9, SHAKE_S = 0.6;
/** 받은 봉투를 안는 자리 · 크기(마일로 몸 좌표). 편지 쓰기 화면(milo-stage)의 가슴께 · 0.22 배를 이 키에 맞춘 값이에요 */
const CHEST = new THREE.Vector3(0, 0.54, 0.65), HELD_SCALE = 0.24, HELD_TILT = -0.15;
const HELD_S = 1.1, FADE_S = 0.35; // 받고 폴짝 두 번(0.84초) 뛴 뒤 몸에 붙은 봉투가 작아지며 사라져요
const ENVELOPE_NDC_Y = -0.4; // 화면 높이 70%
const PICK_R = 0.7, PICK_MIN = 0.05; // 누르는 범위: 월드 반지름 · 최소 화면 반지름(NDC 세로, 844px 에서 약 21px)

type Elf = {
  place: Place; seat: Seat; top: number; holder: THREE.Group; body: THREE.Mesh; shadow: THREE.Mesh; ring: THREE.Mesh;
  next: number; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; a0: number; a1: number;
  hop: number; size: number; spawn: number;
};

/** 가장 가까운 쪽으로 도는 각도 */
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const easeBack = (t: number) => 1 + 3.2 * (t - 1) ** 3 + 2.2 * (t - 1) ** 2;
const outfitFor = (place: Place): MiloOutfit => (place.id === "mt" ? "santa" : place.id === "st" ? "reindeer" : "elf");

/** 합친 도형의 재질 순서. milo-3d 가 재질 userData.layer 로 표시해요(볼터치 decal · 왕관 gold) */
const LAYERS = ["body", "decal", "gold"] as const;

/** 마일로 한 벌을 도형 하나(꼭짓점 색)로 합쳐요. 볼터치 · 왕관은 재질이 달라서 그룹으로 나눠 그려요(캐릭터당 드로 콜 1~3번) */
function shapeOf(outfit: MiloOutfit, color: string, leader: boolean) {
  const milo = buildMilo(outfit, null, new THREE.Color(color).getHex(), 0.5, outfit === "elf" ? { leader } : null); // 31명이라 공을 덜 쪼개요
  milo.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[][] = LAYERS.map(() => []);
  milo.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
    geo.deleteAttribute("uv");
    const m = o.material as THREE.MeshStandardMaterial, c = m.color;
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    parts[Math.max(0, LAYERS.indexOf(m.userData.layer))].push(geo.setAttribute("color", new THREE.BufferAttribute(colors, 3)));
  });
  const layers = parts.map((p) => (p.length ? mergeGeometries(p) : null));
  const used = layers.flatMap((g, i) => (g ? [{ g, i }] : []));
  const merged = mergeGeometries(used.map((u) => u.g), true)!;
  merged.groups.forEach((group, k) => (group.materialIndex = used[k].i));
  parts.flat().forEach((p) => p.dispose());
  used.forEach((u) => u.g.dispose());
  disposeMilo(milo);
  return merged;
}

function blob() {
  const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, "rgba(10,20,34,.62)");
    g.addColorStop(1, "rgba(10,20,34,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

/** 그림자는 장면을 처음 그릴 때 한 번만 계산해요. 캐릭터는 castShadow 를 끄고 바닥 그림자를 직접 깔아요 */
export function createCast({ scene, camera, calm }: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; calm: boolean }): Cast {
  const shapes = new Map<string, THREE.BufferGeometry>();
  const miloMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
  const mats = [miloMat, cheekMaterial(), crownMaterial()]; // LAYERS 순서. 볼터치 · 왕관은 milo-3d 와 같은 재질(꼭짓점 색은 안 써요)
  const shadowGeo = new THREE.PlaneGeometry(1.35, 1.2).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.62, 0.74, 40).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc95c, transparent: true, opacity: 0.9, depthWrite: false });
  const elves = new Map<SeatCode, Elf>();

  const { envelope, glowMat } = buildEnvelope();
  envelope.traverse((o) => {
    o.castShadow = false;
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) { // 밤 조명에서도 크림색이 보이게
      o.material.emissive.copy(o.material.color);
      o.material.emissiveIntensity = 0.25;
    }
  });
  const flyer = envelope.clone(); // 날아가는 봉투: 도형 · 재질은 같이 써요
  flyer.remove(...flyer.children.filter((o) => o instanceof THREE.Mesh && o.material === glowMat));
  envelope.scale.setScalar(0.001);
  envelope.visible = flyer.visible = false;
  scene.add(envelope, flyer);

  let state: CastState | null = null;
  let shakeT = -1, flyT = -1, flyTo: SeatCode | null = null, heldBy: SeatCode | null = null, heldT = 0;
  const chest = new THREE.Vector3(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(HELD_TILT, 0, 0));

  /** 날아온 봉투를 몸에 붙여요: 몸의 자식이라 같이 걷고 뛰어요 */
  function hold(code: SeatCode) {
    const e = elves.get(code);
    if (!e) return;
    flyT = -1; heldBy = code; heldT = 0;
    e.body.add(flyer);
    flyer.position.copy(CHEST);
    flyer.rotation.set(HELD_TILT, 0, 0);
    flyer.scale.setScalar(HELD_SCALE);
    flyer.visible = true;
    hop(code);
  }
  /** 받는 모션이 끝나거나, 다른 캐릭터로 넘어가거나, 다시 보낼 때 몸에서 떼어 장면으로 돌려놔요 */
  function release() {
    if (flyer.parent !== scene) scene.add(flyer);
    heldBy = null;
    flyer.visible = false;
  }
  const flyFrom = new THREE.Vector3(), target = new THREE.Vector3(), v = new THREE.Vector3(), side = new THREE.Vector3();

  function join(code: SeatCode, drop: boolean) {
    const place = placeOf(code), seat = place && seatOf(code);
    if (!seat) return;
    const outfit = outfitFor(place), leader = seat.role === "팀장", key = outfit === "elf" ? `${place.color}${leader ? "+왕관" : ""}` : outfit;
    let shape = shapes.get(key);
    if (!shape) shapes.set(key, (shape = shapeOf(outfit, place.color, leader)));
    const holder = new THREE.Group(), body = new THREE.Mesh(shape, mats);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat), ring = new THREE.Mesh(ringGeo, ringMat);
    holder.position.set(seat.slot[0], place.floor, seat.slot[1]);
    holder.rotation.y = place.id === "mt" ? 1.1 : 0.25 + ((place.seats.indexOf(seat) % 5) - 2) * 0.12;
    body.scale.setScalar(HEIGHT / MILO_HEIGHT);
    shadow.position.y = 0.012;
    ring.position.y = 0.02;
    holder.add(body, shadow, ring);
    scene.add(holder);
    const spawn = drop && !calm ? 0 : -1;
    if (spawn === 0) { holder.scale.setScalar(0.001); body.position.y = 4; }
    elves.set(code, {
      place, seat, top: outfit === "reindeer" ? 1.28 : 1.17, holder, body, shadow, ring,
      next: 0.5 + Math.random() * 4, from: new THREE.Vector3(), to: holder.position.clone(), t: 1, dur: 1, a0: 0, a1: 0,
      hop: -1, size: 1, spawn,
    });
  }

  const hop = (code: SeatCode | null) => {
    const e = code && elves.get(code);
    if (e && !calm && e.spawn < 0) e.hop = 0;
  };

  /** 다음에 걸어갈 곳: 자기 장소 범위 안, 다른 캐릭터(와 아직 안 온 자리)에서 떨어진 곳 */
  function roam(e: Elf) {
    const [x0, x1, z0, z1] = e.place.area, p = e.holder.position;
    for (let i = 0; i < 14; i++) {
      const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0);
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 0.12 * U || d > 0.45 * U || Math.hypot(x - e.seat.slot[0], z - e.seat.slot[1]) > ROAM) continue;
      if (e.place.seats.some((s) => !elves.has(s.code) && Math.hypot(s.slot[0] - x, s.slot[1] - z) < SPACE / 2)) continue; // SPACE 를 다 비우면 혼자인 자리는 갈 곳이 없어요
      const free = [...elves.values()].every((o) => {
        if (o === e) return true;
        const q = o.holder.position;
        return Math.hypot(q.x - x, q.z - z) >= SPACE && Math.hypot(o.to.x - x, o.to.z - z) >= SPACE
          && [0.25, 0.5, 0.75].every((k) => Math.hypot(q.x - p.x - (x - p.x) * k, q.z - p.z - (z - p.z) * k) >= SPACE * 0.7); // 가는 길에 뚫고 지나가지 않게
      });
      if (free) return new THREE.Vector3(x, p.y, z);
    }
    return null;
  }

  function move(code: SeatCode, e: Elf, dt: number, time: number) {
    const h = e.holder, lit = state!.focusSeat === code;
    let walk = 0, lift = 0, squash = 1;
    e.size = calm ? (lit ? 1.3 : 1) : THREE.MathUtils.damp(e.size, lit ? 1.3 : 1, 6, dt);
    let scale = e.size;
    if (e.spawn >= 0) {
      e.spawn = Math.min(1, e.spawn + dt / 0.9);
      scale = Math.max(0.001, easeBack(e.spawn) * e.size);
      lift = (1 - e.spawn) * 4;
      if (e.spawn >= 1) { e.spawn = -1; e.hop = 0; }
    }
    h.scale.setScalar(scale);
    if (lit) { // 카메라 쪽으로 돌아서요
      h.rotation.y += near(Math.atan2(camera.position.x - h.position.x, camera.position.z - h.position.z) - h.rotation.y) * (calm ? 1 : Math.min(1, dt * 7));
      if (e.t < 1) { e.t = 1; e.to.copy(h.position); e.body.rotation.z = 0; }
      e.next = Math.max(e.next, 2);
    } else if (!calm && e.spawn < 0) {
      e.next -= dt;
      if (e.next <= 0 && e.t >= 1) {
        e.next = 1.5 + Math.random() * 4.5;
        const goal = roam(e);
        if (goal) {
          e.t = 0; e.from.copy(h.position); e.to.copy(goal);
          e.dur = Math.max(1.4, e.from.distanceTo(goal) / WALK_SPEED);
          e.a0 = h.rotation.y;
          e.a1 = e.a0 + near(Math.atan2(goal.x - e.from.x, goal.z - e.from.z) - e.a0);
        }
      }
      if (e.t < 1) {
        e.t = Math.min(1, e.t + dt / e.dur);
        const k = e.t < 0.5 ? 2 * e.t * e.t : 1 - (-2 * e.t + 2) ** 2 / 2, sway = Math.sin(e.t * e.dur * Math.PI * 2.4);
        h.position.lerpVectors(e.from, e.to, k);
        h.rotation.y = e.a0 + (e.a1 - e.a0) * Math.min(1, (e.t * e.dur) / 0.5); // 먼저 갈 쪽으로 돌고 걸어요
        walk = Math.abs(sway) * 0.03 * U * Math.min(1, (1 - e.t) * 6);
        e.body.rotation.z = e.t >= 1 ? 0 : 0.08 * sway;
      }
    }
    if (e.hop >= 0) { // 통통 두 번
      e.hop += dt / 0.42;
      if (e.hop >= 2) e.hop = -1;
      else {
        const k = e.hop % 1, decay = e.hop < 1 ? 1 : 0.55;
        lift += Math.sin(Math.PI * k) * 0.11 * U * decay;
        squash = 1 + Math.sin(Math.PI * k) * 0.07 * decay;
      }
    }
    const base = HEIGHT / MILO_HEIGHT, wide = base / Math.sqrt(squash);
    e.body.position.y = (lift + walk) / e.size;
    e.body.scale.set(wide, base * squash, wide);
    e.shadow.scale.setScalar(1 / (1 + lift * 0.5));
    if (e.ring.visible) e.ring.scale.setScalar(calm ? 1 : 1 + 0.06 * Math.sin(time * 3));
  }

  return {
    sync(next) {
      const prev = state;
      state = next;
      const codes = new Set(next.actors.map((a) => a.seat));
      if (heldBy && !codes.has(heldBy)) release();
      for (const [code, e] of elves) if (!codes.has(code)) { scene.remove(e.holder); elves.delete(code); }
      for (const a of next.actors) {
        if (!elves.has(a.seat)) join(a.seat, prev !== null);
        const e = elves.get(a.seat);
        if (e) e.ring.visible = a.mine;
      }
      if (next.focusSeat !== prev?.focusSeat) {
        if (heldBy && next.focusSeat !== heldBy) release(); // 안고 있던 봉투는 그 캐릭터를 보는 동안만
        hop(next.focusSeat);
      }
      if (prev && next.shake !== prev.shake) shakeT = 0;
      if (prev && next.deliverTo && next.deliverTo.nonce !== prev.deliverTo?.nonce && elves.has(next.deliverTo.seat)) {
        release();
        flyTo = next.deliverTo.seat;
        if (calm) hold(flyTo); // 움직임 줄이기: 날지 않고 바로 안겨요
        else {
          flyT = 0;
          camera.updateMatrixWorld();
          envelopeRestPoint(camera, flyFrom, ENVELOPE_NDC_Y);
        }
      }
    },

    update(dt, time) {
      if (!state) return;
      for (const [code, e] of elves) move(code, e, dt, time);
      camera.updateMatrixWorld();
      // ENVELOPE_SCALE 은 fov 35 기준이라 지금 카메라 화각에 맞춰요
      const fit = (ENVELOPE_SCALE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.tan(THREE.MathUtils.degToRad(17.5));
      const show = state.envelope !== null && state.focusSeat !== null && elves.has(state.focusSeat);
      const goal = show ? fit : 0.001;
      envelope.scale.setScalar(calm ? goal : THREE.MathUtils.damp(envelope.scale.x, goal, 10, dt));
      envelope.visible = envelope.scale.x > 0.01;
      if (envelope.visible) {
        envelopeRestPoint(camera, envelope.position, ENVELOPE_NDC_Y);
        envelope.quaternion.copy(camera.quaternion);
        if (!calm) {
          envelope.rotateZ(Math.sin(time * 1.6) * 0.05);
          envelope.position.addScaledVector(camera.up, Math.sin(time * 2) * 0.02);
        }
        if (shakeT >= 0 && !calm) { // MapScene 과 같은 부들부들
          shakeT = Math.min(1, shakeT + dt / SHAKE_S);
          const fade = 1 - shakeT;
          envelope.rotateZ(Math.sin(shakeT * 70) * 0.16 * fade);
          envelope.position.addScaledVector(side.set(1, 0, 0).applyQuaternion(camera.quaternion), Math.sin(shakeT * 55) * 0.035 * fade);
          if (shakeT >= 1) shakeT = -1;
        }
        glowMat.opacity = state.envelope === "open" ? 0.22 + (calm ? 0 : 0.12 * Math.sin(time * 2.4)) : 0;
      }
      const to = flyTo ? elves.get(flyTo) : undefined;
      if (flyT >= 0 && !to) { flyT = -1; flyer.visible = false; }
      if (flyT >= 0 && to) { // 편지 쓰기 화면과 같은 보내기: 포물선으로 날아가며 작아지고 가슴께에 붙어요
        flyer.visible = true;
        flyT = Math.min(1, flyT + dt / FLIGHT_S);
        const k = flyT < 0.5 ? 4 * flyT ** 3 : 1 - (-2 * flyT + 2) ** 3 / 2;
        to.body.updateWorldMatrix(true, false);
        to.body.localToWorld(target.copy(CHEST));
        to.body.getWorldQuaternion(q).multiply(tilt);
        flyer.position.lerpVectors(flyFrom, target, k);
        flyer.position.y += Math.sin(Math.PI * k) * 0.8;
        flyer.quaternion.copy(camera.quaternion).slerp(q, k); // 화면을 보던 봉투가 몸 앞면으로 돌아요
        flyer.rotateZ(Math.sin(Math.PI * k) * 0.6);
        flyer.scale.setScalar(THREE.MathUtils.lerp(fit, HELD_SCALE * to.body.getWorldScale(chest).x, k));
        if (flyT >= 1) hold(flyTo!);
      }
      if (heldBy) { // 받는 모션이 끝나면 몸에 붙은 봉투도 사라져요
        heldT += dt;
        const k = (heldT - HELD_S) / FADE_S;
        if (k >= 1) release();
        else if (k > 0) flyer.scale.setScalar(HELD_SCALE * (1 - k * k));
      }
    },

    pick(ndc) {
      let best: SeatCode | null = null, bestD = Infinity;
      camera.updateMatrixWorld();
      for (const [code, e] of elves) {
        v.copy(e.holder.position).setY(e.holder.position.y + (e.body.position.y + HEIGHT * 0.6) * e.holder.scale.y); // 떨어지는 중에도 보이는 몸을 눌러요
        const depth = -side.copy(v).applyMatrix4(camera.matrixWorldInverse).z;
        if (depth <= 0) continue;
        const radius = Math.max(PICK_MIN, (PICK_R * e.holder.scale.y * camera.projectionMatrix.elements[5]) / depth);
        v.project(camera);
        const d = Math.hypot((v.x - ndc.x) * camera.aspect, v.y - ndc.y);
        if (d <= radius && d < bestD) { best = code; bestD = d; }
      }
      return best;
    },

    position(code, out) {
      const e = elves.get(code);
      if (e) out.copy(e.holder.position);
      return !!e;
    },

    head(code, out) {
      const e = elves.get(code);
      if (e) out.copy(e.holder.position).setY(e.holder.position.y + (e.body.position.y + HEIGHT * e.top) * e.holder.scale.y);
      return !!e;
    },

    dispose() {
      for (const e of elves.values()) scene.remove(e.holder);
      elves.clear();
      scene.remove(envelope, flyer);
      disposeMilo(envelope);
      glowMat.map?.dispose();
      shapes.forEach((s) => s.dispose());
      shadowMat.map?.dispose();
      [...mats, shadowGeo, shadowMat, ringGeo, ringMat].forEach((x) => x.dispose());
    },
  };
}
