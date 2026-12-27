"use client";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { placeOf, seatOf, PLACES, type PlaceId, type PresomaActor, type SeatCode } from "@/entities/presoma/model";
import { aurora } from "@/entities/christmas-map/decor";
import { publicEnv } from "@/shared/config/public-env";
import { createRig, FOV, type View } from "../lib/camera";
import { createCast, type Cast } from "../lib/cast";
import { createLabels } from "../lib/labels";
import { buildVenue } from "../lib/venue";
import styles from "./PresomaScene.module.css";

export type PresomaSceneProps = {
  actors: PresomaActor[];
  focusPlace: PlaceId | null;
  focusSeat: SeatCode | null;
  onFocusPlace: (place: PlaceId | null) => void;
  onFocusSeat: (seat: SeatCode | null) => void;
  envelope?: "sealed" | "open" | null; // 다가간 캐릭터 아래 3D 봉투
  shake?: number; // 바뀔 때마다 봉투가 부들부들 떨어요
  deliverTo?: { seat: SeatCode; nonce: number } | null; // nonce 가 바뀌면 봉투가 그 자리로 날아가요
  onReady?: () => void; // 처음 화면에 그려졌을 때(3D 를 못 그릴 때도)
  onFlatChange?: (flat: boolean) => void; // 3D 를 못 그리면 true
};

/** 지금 보고 있는 장소(캐릭터를 골랐으면 그 캐릭터의 장소) */
const placeIn = (p: PresomaSceneProps) => (p.focusSeat ? placeOf(p.focusSeat) : PLACES.find((x) => x.id === p.focusPlace) ?? null);
const TAP = 10; // 이보다 적게 움직이면 누르기(px). 손가락은 누르는 동안에도 조금 흔들려요

/** 행사장 3D 섬. 카메라 · 라벨 · 캐릭터 표시만 맡고 편지 상태는 props 로만 받아요. 부모를 꽉 채워요 */
export function PresomaScene(props: PresomaSceneProps) {
  const { actors, focusPlace, focusSeat, envelope = null, shake = 0, deliverTo = null, onFocusPlace, onFocusSeat } = props;
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const castRef = useRef<Cast | null>(null);
  const refocus = useRef(() => {});
  const [dropTo, setDropTo] = useState<PlaceId | null>(null); // 끄는 중: 지금 놓으면 옮겨 갈 장소
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { latest.current.onFlatChange?.(failed); if (failed) latest.current.onReady?.(); }, [failed]);

  useEffect(() => {
    const canvas = canvasRef.current, tags = tagsRef.current;
    if (!canvas || !tags) return;
    let renderer: T.WebGLRenderer;
    try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
    catch { queueMicrotask(() => setFailed(true)); return; }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // 그림자를 던지는 것은 모두 고정이라 한 번만 계산해요
    renderer.shadowMap.needsUpdate = true;
    if (publicEnv.appEnv !== "production") Object.assign(canvas, { rendererInfo: renderer.info }); // 메모리 누수 확인용

    const scene = new T.Scene();
    const font = getComputedStyle(canvas).fontFamily;
    const venue = buildVenue(scene, font);
    const camera = new T.PerspectiveCamera(FOV, 1, 1, 800);
    scene.add(camera);
    // 오로라: 섬을 돌려도 하늘 위쪽에 남게 카메라에 붙여요(섬보다 뒤)
    const sky = aurora(new T.Vector3(), 26);
    sky.position.set(0, 51, -450);
    sky.userData.alpha = 0.55;
    camera.add(sky);
    const rig = createRig(camera);
    const cast = createCast({ scene, camera, calm });
    castRef.current = cast;

    // 내리는 눈. 모션 줄이기면 멈춘 눈
    const N = 420, flakes = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { flakes[i * 3] = (Math.random() - 0.5) * 62; flakes[i * 3 + 1] = Math.random() * 34 - 10; flakes[i * 3 + 2] = (Math.random() - 0.5) * 46; }
    const snowGeometry = new T.BufferGeometry();
    snowGeometry.setAttribute("position", new T.BufferAttribute(flakes, 3));
    const snow = new T.Points(snowGeometry, new T.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.75, depthWrite: false }));
    snow.frustumCulled = false;
    scene.add(snow);

    // 카메라
    let width = 1, height = 1;
    const seatAt = new T.Vector3();
    const view = (): View => {
      const p = latest.current, place = placeIn(p), seat = p.focusSeat;
      if (!seat) return { place, seat: null };
      if (!cast.position(seat, seatAt)) { const [x, z] = seatOf(seat)!.slot; seatAt.set(x, place!.floor, z); }
      return { place, seat: seatAt };
    };
    refocus.current = () => { rig.reset(); rig.startAngle(view()); };

    const labels = createLabels(tags, styles, {
      place: (id) => { latest.current.onFocusSeat(null); latest.current.onFocusPlace(id); },
      seat: (code) => latest.current.onFocusSeat(code),
    });
    let alive = true;
    void document.fonts.load(`700 40px ${font}`, "프리소마").then(() => {
      if (!alive) return;
      venue.redrawSigns(font);
      labels.remeasure();
    }, () => {});

    const resize = () => {
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      width = canvas.clientWidth; height = canvas.clientHeight;
      const reshaped = rig.resize(width, height);
      renderer.setSize(width, height, false);
      sky.scale.set(Math.max(6, (width / height) * 10.5), 9, 9);
      venue.setBulbSize(T.MathUtils.clamp(height / 90, 6, 11) * renderer.getPixelRatio());
      if (reshaped && !placeIn(latest.current)) rig.startAngle(view());
    };

    // 입력: 섬 전체가 보이면 끌기 = 회전, 가까이에서는 끌기 = 이동(놓으면 가까운 장소로), 두 손가락 · 휠 = 확대, 누르기 = 캐릭터 또는 장소
    const pointers = new Map<number, [number, number]>();
    let from: [number, number] = [0, 0], dragging = false, pinch = 0, middle: [number, number] = [0, 0];
    const at = (x: number, y: number): [number, number] => { const r = canvas.getBoundingClientRect(); return [x - r.left, y - r.top]; };
    const down = (e: PointerEvent) => {
      if (e.currentTarget === canvas) canvas.setPointerCapture(e.pointerId); // 이름표에서 시작하면 끌 때 잡아요(먼저 잡으면 이름표가 안 눌려요)
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 1) { dragging = false; from = [e.clientX, e.clientY]; }
      pinch = 0;
    };
    const move = (e: PointerEvent) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 1) {
        if (!dragging && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < TAP) return;
        if (!dragging) canvas.setPointerCapture(e.pointerId);
        dragging = true;
        const p = latest.current;
        if (p.focusSeat || (!p.focusPlace && rig.whole)) rig.rotate(dx, dy);
        else {
          rig.move(dx, dy);
          const next = p.focusPlace && rig.nearest(PLACES).id;
          setDropTo(next === p.focusPlace ? null : next);
        }
      } else {
        const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (pinch && d) {
          const still = !!latest.current.focusSeat; // 캐릭터를 보는 중에는 가운데에 둬요
          rig.zoomBy(pinch / d, still ? undefined : mid);
          if (!still) rig.move(mid[0] - middle[0], mid[1] - middle[1]);
        }
        pinch = d; middle = mid;
        if (!dragging) for (const id of pointers.keys()) canvas.setPointerCapture(id);
        dragging = true;
      }
    };
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || pointers.size) return;
      setDropTo(null);
      const p = latest.current;
      if (dragging) {
        if (p.focusSeat || !p.focusPlace) return;
        const next = rig.nearest(PLACES).id; // 옆 장소까지 끌었으면 그 장소로 옮겨 가요
        if (next !== p.focusPlace) p.onFocusPlace(next);
        return;
      }
      if (e.type !== "pointerup" || e.currentTarget !== canvas) return; // 이름표는 스스로 눌려요
      const [x, y] = at(e.clientX, e.clientY);
      ndc.set((x / width) * 2 - 1, 1 - (y / height) * 2);
      const seat = cast.pick(ndc);
      if (seat) { p.onFocusSeat(seat); return; }
      ray.setFromCamera(ndc, camera);
      const id = ray.intersectObjects(venue.hits, false)[0]?.object.userData.place as PlaceId | undefined;
      if (id && id !== placeIn(p)?.id) { p.onFocusSeat(null); p.onFocusPlace(id); }
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); rig.zoomBy(Math.exp(e.deltaY * 0.0012), latest.current.focusSeat ? undefined : at(e.clientX, e.clientY)); };
    const lost = (e: Event) => { e.preventDefault(); renderer.setAnimationLoop(null); setFailed(true); };
    const surfaces: HTMLElement[] = [canvas, tags]; // 이름표 위에서 시작한 끌기 · 확대도 받아요
    for (const el of surfaces) {
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("wheel", wheel, { passive: false });
    }
    canvas.addEventListener("webglcontextlost", lost);

    resize();
    rig.startAngle(view());
    rig.aim(view());
    rig.snap(calm ? 1 : 1.35);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let lastTime = 0, drawn = false;
    renderer.setAnimationLoop((ms) => {
      const now = ms / 1000, dt = Math.min(0.05, now - lastTime), time = calm ? 0 : now;
      lastTime = now;
      rig.aim(view());
      rig.apply(calm ? -1 : dt, dragging && pointers.size > 0);
      if (!calm) {
        for (let i = 0; i < N; i++) {
          flakes[i * 3 + 1] -= dt * (0.5 + (i % 5) * 0.12);
          flakes[i * 3] += dt * 0.12 * Math.sin(now * 0.5 + i);
          if (flakes[i * 3 + 1] < -10) flakes[i * 3 + 1] = 24;
        }
        snowGeometry.attributes.position.needsUpdate = true;
      }
      venue.update(time);
      sky.userData.update(time);
      cast.update(dt, time); // 모션 줄이기는 cast 가 calm 으로 처리해요. time 은 0 으로 멈춰요
      renderer.render(scene, camera);
      const p = latest.current;
      labels.update({ camera, width, height, actors: p.actors, place: placeIn(p)?.id ?? null, focusSeat: p.focusSeat, cast });
      if (!drawn) { drawn = true; p.onReady?.(); }
    });

    return () => {
      alive = false;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      for (const el of surfaces) {
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", up);
        el.removeEventListener("wheel", wheel);
      }
      canvas.removeEventListener("webglcontextlost", lost);
      refocus.current = () => {};
      castRef.current = null;
      cast.dispose();
      labels.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Light) { o.dispose(); return; }
        if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite)) return;
        if (!(o instanceof T.Sprite)) o.geometry.dispose(); // Sprite 는 three 가 함께 쓰는 geometry
        for (const m of [o.material].flat() as T.MeshStandardMaterial[]) { m.map?.dispose(); m.dispose(); }
      });
      renderer.dispose();
    };
  }, [attempt]);

  // 장면을 만드는 효과보다 뒤에 둬야 새 장면이 첫 상태를 받아요
  useEffect(() => { castRef.current?.sync({ actors, focusSeat, envelope, shake, deliverTo }); }, [actors, focusSeat, envelope, shake, deliverTo, attempt]);
  useEffect(() => { refocus.current(); }, [focusPlace, focusSeat]);

  // 아래 버튼: 이미 그 장소면 상태가 그대로라, 옮기거나 확대한 화면만 되돌려요
  const mine = actors.find((a) => a.mine);
  const home = mine && placeOf(mine.seat);
  const here = placeIn(props)?.id ?? null;
  const go = (place: PlaceId | null) => { onFocusSeat(null); onFocusPlace(place); refocus.current(); };
  const step = (by: 1 | -1) => {
    const i = PLACES.findIndex((p) => p.id === here);
    return PLACES[i < 0 ? (by > 0 ? 0 : PLACES.length - 1) : (i + by + PLACES.length) % PLACES.length];
  };

  const prev = step(-1), next = step(1);
  // 버튼 위 한 줄 설명: 옮기기 전에 어디로 가는지 알려 줘요(캐릭터를 볼 때는 봉투 자리라 숨겨요)
  const drop = PLACES.find((p) => p.id === dropTo);
  const hint = drop ? `${drop.team} ${drop.num ? "부스" : "자리"}로 이동 중` : here ? `이전 ${prev.team} · 다음 ${next.team}` : "부스를 누르면 가까이 볼 수 있어요";

  return (
    <div className={styles.screen}>
      <canvas key={attempt} ref={canvasRef} className={styles.canvas} role="img" aria-label="프리소마 1기 성과공유회 행사장 3D 모형. 끌면 돌리거나 옮기고 휠이나 두 손가락으로 확대해요." />
      <div ref={tagsRef} className={styles.tags} hidden={failed} />
      {!failed && !focusSeat && <p className={styles.hint} role="status">{hint}</p>}
      {failed ? (
        <div className={styles.fail} role="status">
          <p>이 브라우저에서는 3D 섬을 보여 드릴 수 없어요.</p>
          <button type="button" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>3D 로 다시 보기</button>
        </div>
      ) : (
        <div className={styles.nav} role="group" aria-label="장소 이동">
          <button type="button" aria-label={`이전 장소 ${prev.team}`} onClick={() => go(prev.id)}><ArrowIcon /></button>
          {home && <button type="button" aria-pressed={here === home.id && !focusSeat} onClick={() => go(home.id)}>{home.num ? "내 팀으로" : "내 자리로"}</button>}
          <button type="button" aria-pressed={!here} onClick={() => go(null)}>전체 보기</button>
          <button type="button" aria-label={`다음 장소 ${next.team}`} onClick={() => go(next.id)}><ArrowIcon right /></button>
        </div>
      )}
    </div>
  );
}

function ArrowIcon({ right }: { right?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={right ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} />
    </svg>
  );
}
