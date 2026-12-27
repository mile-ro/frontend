import * as T from "three";
import { PLACES, placeOf, seatOf, type PlaceId, type PresomaActor, type SeatCode } from "@/entities/presoma/model";
import type { Cast } from "./cast";

/**
 * 3D 위에 뜨는 이름표(DOM). 장소 · 캐릭터 · 안내 글자를 한 번에 배치해요.
 * 겹치면 부스는 번호만 남기고, 그래도 겹치면 서로 밀어내요. 안내 글자는 겹치면 숨겨요.
 */
const K = 1.2;
const MARKS: [string, number, number, number][] = [["창(바다 쪽)", -3.6, 0.3, -7.6], ["발표 좌석", -5, 0.9, 0.35], ["센터 안내데스크", -3, 1.1, 5.3], ["다과", 4.05, 1.4, 5.3], ["출입구", 6.55, 0.1, 7.8], ["센터 업무 공간", 13.6, 1, 0.8], ["단상", -12.8, 0.6, 3.1]];
const TOP = 72, BOTTOM = 140; // 제목 · 아래 버튼 자리

type Tag = { el: HTMLElement; key: string; w: number; h: number; x: number; y: number; booth: boolean };

export type LabelView = {
  camera: T.Camera; width: number; height: number;
  actors: PresomaActor[]; place: PlaceId | null; focusSeat: SeatCode | null; cast: Cast;
};

export function createLabels(
  container: HTMLElement,
  css: Record<string, string>,
  on: { place(id: PlaceId): void; seat(code: SeatCode): void },
) {
  const make = (className: string, click?: () => void): Tag => {
    const el = document.createElement(click ? "button" : "span");
    el.className = `${css.tag} ${className}`;
    el.style.visibility = "hidden";
    if (el instanceof HTMLButtonElement && click) { el.type = "button"; el.onclick = click; }
    container.appendChild(el);
    return { el, key: "", w: 0, h: 0, x: 0, y: 0, booth: false };
  };
  const places = PLACES.map((p) => {
    const tag = make(p.num ? css.booth : "", () => on.place(p.id));
    tag.booth = !!p.num;
    tag.el.dataset.place = p.id;
    return { p, tag, at: new T.Vector3(...p.label) };
  });
  const marks = MARKS.map(([name, x, y, z]) => {
    const tag = make(css.mark);
    tag.el.textContent = name;
    return { tag, at: new T.Vector3(x * K, y, z * K) };
  });
  const people = new Map<SeatCode, Tag>();
  const v = new T.Vector3();
  let tight = false;

  /** 글자가 바뀐 이름표만 다시 재요. 접은 상태가 아닐 때의 크기예요 */
  function measure(tag: Tag, key: string, write: () => void) {
    if (tag.key === key && tag.w) return;
    tag.key = key;
    write();
    delete container.dataset.min;
    tag.w = tag.el.offsetWidth;
    tag.h = tag.el.offsetHeight;
    if (tight) container.dataset.min = "";
  }

  /** 화면 좌표를 tag.x · y 에 담고 보이는지 돌려줘요 */
  function project(tag: Tag, at: T.Vector3, view: LabelView, on: boolean) {
    v.copy(at).project(view.camera);
    tag.x = (v.x * 0.5 + 0.5) * view.width;
    tag.y = (-v.y * 0.5 + 0.5) * view.height;
    const visible = on && v.z < 1 && tag.x > -60 && tag.x < view.width + 60 && tag.y > TOP - 40 && tag.y < view.height;
    tag.el.style.visibility = visible ? "" : "hidden";
    return visible;
  }
  const put = (tag: Tag, shift = "-50%") => { tag.el.style.transform = `translate(${tag.x.toFixed(1)}px,${tag.y.toFixed(1)}px) translate(-50%,${shift})`; };

  return {
    /** 글꼴이 바뀌면 크기를 다시 재요 */
    remeasure() { for (const t of [...places.map((p) => p.tag), ...marks.map((m) => m.tag), ...people.values()]) t.w = 0; },
    update(view: LabelView) {
      const { width, actors, place, focusSeat, cast } = view;
      const narrow = width < 560, shown: Tag[] = [], notes: Tag[] = [];
      for (const { p, tag, at } of places) {
        const count = actors.reduce((n, a) => n + (a.seat.startsWith(p.id) ? a.letterCount : 0), 0);
        const name = narrow && p.num ? p.team : p.name;
        measure(tag, `${name}|${narrow}|${count}`, () => {
          const num = p.num ? [Object.assign(document.createElement("b"), { textContent: String(p.num) })] : [];
          const label = Object.assign(document.createElement("span"), { textContent: name, className: css.name });
          const letters = narrow ? [] : [Object.assign(document.createElement("i"), { textContent: String(count) })];
          tag.el.replaceChildren(...num, label, ...letters);
          tag.el.setAttribute("aria-label", `${p.num ? `${p.num}번 부스 ${p.name} ` : ""}${p.team} 편지 ${count}통`);
        });
        if (project(tag, at, view, !place)) shown.push(tag);
      }

      const seats = new Set(actors.map((a) => a.seat));
      for (const [code, tag] of people) if (!seats.has(code)) { tag.el.remove(); people.delete(code); }
      for (const { seat, mine } of actors) {
        const focused = seat === focusSeat;
        const wanted = focusSeat ? focused : place ? placeOf(seat).id === place : mine;
        let tag = people.get(seat);
        if (!tag && !wanted) continue;
        if (!tag) people.set(seat, (tag = make(css.who, () => on.seat(seat))));
        const found = wanted && (focused ? cast.head(seat, v) : cast.position(seat, v));
        if (!found) { tag.el.style.visibility = "hidden"; continue; }
        const at = v.clone();
        const text = (mine && !focused ? "나 · " : "") + (seatOf(seat)?.nickname ?? "");
        const t = tag;
        measure(t, `${text}|${focused}|${mine}`, () => {
          t.el.textContent = text;
          t.el.classList.toggle(css.me, mine);
          t.el.classList.toggle(css.focused, focused);
        });
        if (!project(t, at, view, true)) continue;
        if (focused) put(t, "calc(-100% - 8px)"); // 머리 위
        else { t.y += t.h / 2; shown.push(t); } // 발아래
      }
      for (const { tag, at } of marks) {
        measure(tag, "mark", () => {});
        if (project(tag, at, view, !place && !focusSeat && width >= 700)) notes.push(tag);
      }

      // 부스 이름까지 넣어 겹치면 번호만. 접었다 폈다 깜빡이지 않게 펼 때는 여유를 둬요
      const booths = places.map((x) => x.tag).filter((t) => shown.includes(t));
      const margin = tight ? 1.12 : 1;
      tight = booths.some((a, i) => booths.some((b, j) => j > i && Math.abs(a.y - b.y) < ((a.h + b.h) / 2) * margin && Math.abs(a.x - b.x) < ((a.w + b.w) / 2) * margin));
      if (tight) container.dataset.min = ""; else delete container.dataset.min;

      const small = narrow ? 28 : 32;
      const size = (t: Tag) => ({ w: (tight && t.booth ? small : t.w) + 4, h: t.h + 4 });
      const sizes = shown.map(size);
      const keep = (t: Tag, s: { w: number; h: number }) => {
        t.x = T.MathUtils.clamp(t.x, s.w / 2, Math.max(s.w / 2, width - s.w / 2));
        t.y = T.MathUtils.clamp(t.y, TOP + s.h / 2, Math.max(TOP + s.h / 2, view.height - BOTTOM - s.h / 2));
      };
      shown.forEach((t, i) => keep(t, sizes[i]));
      for (let pass = 0; pass < 60; pass++) {
        let moved = false;
        for (let i = 0; i < shown.length; i++)
          for (let j = i + 1; j < shown.length; j++) {
            const a = shown[i], b = shown[j], dx = b.x - a.x, dy = b.y - a.y;
            const ox = (sizes[i].w + sizes[j].w) / 2 - Math.abs(dx), oy = (sizes[i].h + sizes[j].h) / 2 - Math.abs(dy);
            if (ox <= 0.5 || oy <= 0.5) continue;
            moved = true;
            if (ox < oy) { const s = ((dx < 0 ? -1 : 1) * ox) / 2; a.x -= s; b.x += s; }
            else { const s = ((dy < 0 ? -1 : 1) * oy) / 2; a.y -= s; b.y += s; }
            keep(a, sizes[i]);
            keep(b, sizes[j]);
          }
        if (!moved) break;
      }
      shown.forEach((t) => put(t));
      for (const t of notes) {
        const covered = shown.some((s, i) => Math.abs(s.x - t.x) < (sizes[i].w + t.w) / 2 && Math.abs(s.y - t.y) < (sizes[i].h + t.h) / 2);
        t.el.style.opacity = covered ? "0" : "1";
        put(t);
      }
    },
    dispose() { container.replaceChildren(); },
  };
}
