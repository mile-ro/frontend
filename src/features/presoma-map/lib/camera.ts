import * as T from "three";
import type { Place } from "@/entities/presoma/model";
import { rim } from "./venue";

/** 행사장 카메라: 섬 · 장소 · 캐릭터 중 무엇을 보는지와 화면 크기로 목표를 정하고 부드럽게 따라가요(배치도 시안의 값) */
export const FOV = 26;
const TH = Math.tan(T.MathUtils.degToRad(FOV / 2));
const K = 1.2, ELF = 1.3; // 공간 배율 · 캐릭터 키
const TAU = Math.PI * 2;
/** 섬 전체가 화면에 들어오는지 재는 바깥 점들: 눈 덮인 가장자리(위 · 아래)와 그 위에 선 것 */
const EXTENT = Array.from({ length: 32 }, (_, i) => rim((i / 32) * TAU, 1.012))
  .flatMap(([x, z]) => [-1.6, 1.6].map((y) => [x, y, z]));

export type View = { place: Place | null; seat: T.Vector3 | null /* 다가간 캐릭터 발 위치 */ };

export function createRig(camera: T.PerspectiveCamera) {
  const cur = { az: 0.9, pol: 0.8, d: 90, x: 0, y: 0, z: -0.7, b: 0, t: 0 };
  const goal = { ...cur };
  let zoom = 1, width = 1, height = 1;

  function aim({ place, seat }: View) {
    goal.b = seat ? height * 0.4 : 134; // 아래: 회전 버튼 · 편지 버튼 자리(캐릭터에게 다가가면 봉투 자리)
    goal.t = seat ? 130 : width < 560 ? 84 : 70; // 위: 제목 자리
    const hx = (TH * Math.max(120, width - 16)) / height;
    const hy = (TH * Math.max(120, height - goal.b - goal.t)) / height;
    let d = 0;
    if (place && seat) {
      goal.x = seat.x; goal.y = place.floor + ELF * 0.72; goal.z = seat.z;
      d = 1.3 / Math.min(hx, hy);
    } else if (place) {
      goal.x = place.x; goal.y = place.view.y; goal.z = place.view.z;
      d = place.view.r / Math.min(hx, hy);
    } else {
      goal.x = 0; goal.y = -0.2; goal.z = -0.7 * K;
      const s = Math.sin(goal.az), c = Math.cos(goal.az), sp = Math.sin(goal.pol), cp = Math.cos(goal.pol);
      for (const [x, y, z0] of EXTENT) {
        const z = z0 + 0.7 * K, across = x * c - z * s, f = x * s + z * c, toward = f * sp + y * cp, up = y * sp - f * cp;
        d = Math.max(d, Math.abs(across) / hx + toward, Math.abs(up) / hy + toward);
      }
    }
    goal.d = Math.min(300, d * zoom); // 좁은 폰의 평면도는 250 쯤 필요해요
  }

  /** 장소와 화면 비율에 맞는 처음 방향 */
  function startAngle({ place, seat }: View) {
    const a = width / height;
    const az = place ? (place.id === "mt" ? 0.85 : 0.28) : a < 0.8 ? 1.02 : a < 1.25 ? 0.6 : 0.34;
    goal.az = az + TAU * Math.round((cur.az - az) / TAU);
    const front = !!place?.num && place.num < 4; // 뒷줄 부스(b1~b3)는 표지판이 가려 더 위에서 봐요
    goal.pol = !place ? (a < 0.8 ? 0.74 : 0.66) : seat ? (place.num ? (front ? 0.72 : 1.02) : 1.12) : front ? 0.78 : 0.98;
  }

  return {
    get azimuth() { return cur.az; },
    aim,
    startAngle,
    /** 크기가 바뀌면 true 를 돌려줘요: 화면 모양(세로 · 정사각 · 가로)이 달라져 처음 방향을 다시 잡아야 할 때 */
    resize(w: number, h: number) {
      const shape = (a: number) => (a < 0.8 ? 0 : a < 1.25 ? 1 : 2);
      const changed = shape(w / h) !== shape(width / height);
      width = w; height = h;
      camera.aspect = w / h;
      return changed;
    },
    zoomBy(k: number) { zoom = T.MathUtils.clamp(zoom * k, 0.35, 1.5); },
    resetZoom() { zoom = 1; },
    drag(dx: number, dy: number) {
      goal.az -= dx * 0.006;
      goal.pol = T.MathUtils.clamp(goal.pol - dy * 0.005, 0.3, 1.32);
    },
    turn(a: number, view: View) {
      if (goal.pol < 0.3) startAngle(view);
      goal.az += a;
    },
    flat() {
      zoom = 1;
      goal.az = TAU * Math.round(cur.az / TAU);
      goal.pol = 0.02;
    },
    spin(dt: number) { goal.az += dt * 0.35; },
    /** 바로 목표로(처음 한 번). intro 배만큼 멀리서 다가가요 */
    snap(intro = 1) { Object.assign(cur, goal); cur.d *= intro; },
    apply(dt: number) {
      const k = dt < 0 ? 1 : 1 - Math.exp(-dt * 4.2); // dt < 0: 모션 줄이기
      for (const key of Object.keys(cur) as (keyof typeof cur)[]) cur[key] += (goal[key] - cur[key]) * k;
      camera.position.set(
        cur.x + cur.d * Math.sin(cur.pol) * Math.sin(cur.az),
        cur.y + cur.d * Math.cos(cur.pol),
        cur.z + cur.d * Math.sin(cur.pol) * Math.cos(cur.az),
      );
      camera.lookAt(cur.x, cur.y, cur.z);
      camera.setViewOffset(width, height, 0, (cur.b - cur.t) / 2, width, height);
      camera.updateMatrixWorld();
    },
  };
}
