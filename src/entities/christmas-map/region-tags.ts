import * as T from "three";
import { sidoShortLabel } from "@/entities/sigungu/lib/regions";
import { ELF_HEIGHT, type Elf } from "./island";

/**
 * 시 · 도 이름표 자리 (#124). 섬 전체를 볼 때 요정이 있는 시 · 도마다 「서울 4」 이름표가 하나씩 떠요(그리는 건 MapScene).
 * - 자리: 가로는 그 시 · 도 요정들 가운데, 세로는 그중 가장 높이 보이는 요정 머리보다 GAP_PX 위(요정을 가리지 않아요)
 * - 비켜 서지 않아요. 겹치면 앞뒤로 겹쳐 보이고, 화면 아래쪽(카메라에 가까운) 이름표가 앞이에요(order)
 * - 다가가면(요정 이름표가 뜨는 확대) 사라지고 요정 이름표가 대신 떠요
 */
export type RegionTag = { name: string; count: number; mine: boolean; x: number; y: number; shown: number; order: number };
type Rect = { x0: number; y0: number; x1: number; y1: number };
type Region = { members: Elf[]; tag: RegionTag; rect: Rect | null };

const TAG_H = 30;
const GAP_PX = 14; // 요정 머리와 이름표 사이

export function createRegionTags(elves: Elf[], mine: number | null) {
  const bySido = new Map<string, Elf[]>();
  for (const elf of elves) {
    const name = sidoShortLabel(elf.code) || "?";
    bySido.set(name, [...(bySido.get(name) ?? []), elf]);
  }
  const regions: Region[] = [...bySido].map(([name, members]) => ({
    members, rect: null,
    tag: { name, count: members.length, mine: members.some((m) => m.pinIndex === mine), x: 0, y: 0, shown: 0, order: 0 },
  }));

  const world = new T.Vector3();
  /** 매 프레임: 이름표 화면 자리(아래 가운데)와 보임 정도. tagWidth: 이름표 실제 폭(px). show=false 면 모두 사라져요 */
  function update(camera: T.Camera, w: number, h: number, dt: number, show: boolean, calm: boolean, tagWidth: (tag: RegionTag) => number) {
    for (const r of regions) {
      let sum = 0, top = Infinity, base = -Infinity;
      for (const m of r.members) {
        m.holder.getWorldPosition(world);
        const foot = world.clone().project(camera);
        world.y += ELF_HEIGHT * 1.18 * m.holder.scale.y; // 머리 꼭대기(모자 · 귀 포함)
        world.project(camera);
        sum += world.x;
        top = Math.min(top, (1 - world.y) * h / 2);
        base = Math.max(base, (1 - foot.y) * h / 2);
      }
      const sx = (1 + sum / r.members.length) * w / 2, sy = top - GAP_PX;
      const tw = tagWidth(r.tag);
      const x = T.MathUtils.clamp(sx, tw / 2 + 8, w - tw / 2 - 8); // 화면 안에(가장자리여도)
      const offscreen = sx < -20 || sx > w + 20 || sy < 90 || sy > h + 20;
      const want = show && !offscreen ? 1 : 0;
      r.tag.shown = calm ? want : T.MathUtils.damp(r.tag.shown, want, 9, dt);
      r.tag.x = x; r.tag.y = sy; r.tag.order = Math.round(base); // 요정 발이 화면 아래쪽일수록(가까울수록) 앞
      r.rect = r.tag.shown > 0.5 ? { x0: x - tw / 2, x1: x + tw / 2, y0: sy - TAG_H, y1: sy } : null;
    }
    return regions.map((r) => r.tag);
  }

  /** 화면 (x, y)에 있는 이름표(겹치면 앞에 그려진 것): 그 시 · 도 요정 핀 번호들과 가운데(세계 좌표), 퍼진 정도 */
  function pick(x: number, y: number) {
    const hit = regions
      .filter((r) => r.rect && x >= r.rect.x0 - 6 && x <= r.rect.x1 + 6 && y >= r.rect.y0 - 6 && y <= r.rect.y1 + 6)
      .sort((a, b) => b.tag.order - a.tag.order)[0];
    if (!hit) return null;
    const at = hit.members.map((m) => m.holder.getWorldPosition(new T.Vector3()));
    const center = at.reduce((sum, p) => sum.add(p), new T.Vector3()).divideScalar(at.length);
    const spread = Math.max(0.2, ...at.map((p) => p.distanceTo(center)));
    return { pins: hit.members.map((m) => m.pinIndex), center, spread };
  }
  return { update, pick };
}
