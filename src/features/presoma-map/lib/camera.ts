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
  const pan = { x: 0, z: 0 }; // 손으로 옮긴 거리(장소 · 섬 가운데에서)
  /** 화면에서 끈 만큼(px)을 바닥 위 거리로 */
  const ground = (dx: number, dy: number) => {
    const unit = (2 * TH * goal.d) / height, s = Math.sin(goal.az), c = Math.cos(goal.az), y = dy / Math.max(0.35, Math.cos(goal.pol));
    return { x: (dx * c + y * s) * unit, z: (y * c - dx * s) * unit };
  };
  const slide = (dx: number, dz: number) => {
    pan.x += T.MathUtils.clamp(goal.x + dx, -15, 17) - goal.x; pan.z += T.MathUtils.clamp(goal.z + dz, -7, 8) - goal.z; // 섬 밖으로는 못 나가요
    goal.x = T.MathUtils.clamp(goal.x + dx, -15, 17); goal.z = T.MathUtils.clamp(goal.z + dz, -7, 8);
  };

  function aim({ place, seat }: View) {
    goal.b = seat ? height * 0.4 : 134; // 아래: 회전 버튼 · 편지 버튼 자리(캐릭터에게 다가가면 봉투 자리)
    goal.t = seat ? 130 : width < 560 ? 84 : 70; // 위: 제목 자리
    const hx = (TH * Math.max(120, width - 16)) / height;
    const hy = (TH * Math.max(120, height - goal.b - goal.t)) / height;
    let d = 0, whole = 0;
    { // 섬 전체가 들어오는 거리: 장소 · 캐릭터를 볼 때도 이보다 멀리(작게) 빼지 않아요
      const s = Math.sin(goal.az), c = Math.cos(goal.az), sp = Math.sin(goal.pol), cp = Math.cos(goal.pol);
      for (const [x, y, z0] of EXTENT) {
        const z = z0 + 0.7 * K, across = x * c - z * s, f = x * s + z * c, toward = f * sp + y * cp, up = y * sp - f * cp;
        whole = Math.max(whole, Math.abs(across) / hx + toward, Math.abs(up) / hy + toward);
      }
    }
    if (place && seat) {
      goal.x = seat.x; goal.y = place.floor + ELF * 0.72; goal.z = seat.z;
      d = 1.3 / Math.min(hx, hy);
    } else if (place) {
      goal.x = place.x + pan.x; goal.y = place.view.y; goal.z = place.view.z + pan.z;
      d = place.view.r / Math.min(hx, hy);
    } else {
      goal.x = pan.x; goal.y = -0.2; goal.z = -0.7 * K + pan.z;
      d = whole;
    }
    if (d * zoom > whole) zoom = Math.max(0.35, whole / d); // 전체 보기보다 더 작게는 안 줄어요. 줄인 만큼 zoom 도 묶어 둬서 다시 당기면 바로 커져요
    goal.d = Math.min(300, d * zoom);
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
    /** 확대. x · y(화면 px)를 주면 그 자리가 손가락 아래에 그대로 있게 옮겨요 */
    zoomBy(k: number, at?: [x: number, y: number]) {
      const next = T.MathUtils.clamp(zoom * k, 0.35, 1.5), ratio = next / zoom;
      if (at && ratio !== 1) {
        const g = ground(at[0] - width / 2, at[1] - (goal.t + height - goal.b) / 2);
        slide(g.x * (1 - ratio), g.z * (1 - ratio));
      }
      zoom = next;
    },
    /** 확대 · 옮긴 거리를 없애고 처음 자리로 */
    reset() { zoom = 1; pan.x = pan.z = 0; },
    /** 섬 전체가 화면에 들어오면 옮길 곳이 없어서 끌기로 돌려요 */
    get whole() { return zoom > 0.95; },
    rotate(dx: number, dy: number) {
      goal.az -= dx * 0.0035;
      goal.pol = T.MathUtils.clamp(goal.pol - dy * 0.002, 0.5, 1.12); // 바로 위 · 바닥 높이까지는 안 가요
    },
    /** 지도처럼 끈 만큼 옮겨요 */
    move(dx: number, dy: number) { const g = ground(-dx, -dy); slide(g.x, g.z); },
    /** 지금 화면 가운데에 가장 가까운 장소 */
    nearest(places: Place[]) {
      const far = (p: Place) => Math.hypot(p.x - goal.x, p.view.z - goal.z);
      return places.reduce((a, b) => (far(b) < far(a) ? b : a));
    },
    /** 바로 목표로(처음 한 번). intro 배만큼 멀리서 다가가요 */
    snap(intro = 1) { Object.assign(cur, goal); cur.d *= intro; },
    apply(dt: number, held = false) { // held: 끄는 동안에는 손가락에 바로 붙어요
      const k = dt < 0 ? 1 : 1 - Math.exp(-dt * (held ? 18 : 4.2)); // dt < 0: 모션 줄이기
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
