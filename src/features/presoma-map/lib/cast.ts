import type * as THREE from "three";
import type { PresomaActor, SeatCode } from "@/entities/presoma/model";

/**
 * 행사장 장면(PresomaScene)과 캐릭터 · 봉투(#219)의 경계.
 * 장면은 배경 · 카메라 · 라벨(캐릭터 이름표 포함) · 입력을, cast 는 캐릭터 · 봉투 메시와 움직임을 맡아요.
 * #219 는 createCast 본문만 채워요.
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

/** 그림자는 장면을 처음 그릴 때 한 번만 계산해요. 캐릭터는 castShadow 를 끄고 바닥 그림자를 직접 깔아요 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- #219 가 쓰는 시그니처
export function createCast(_ctx: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; calm: boolean }): Cast {
  return { sync() {}, update() {}, pick: () => null, position: () => false, head: () => false, dispose() {} };
}
