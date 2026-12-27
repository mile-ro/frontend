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
type Controls = { turn(a: number): void; toggleAuto(): void; toggleFlat(): void; home(): void; refocus(): void };
const NONE: Controls = { turn() {}, toggleAuto() {}, toggleFlat() {}, home() {}, refocus() {} };

/** 행사장 3D 섬. 카메라 · 라벨 · 캐릭터 표시만 맡고 편지 상태는 props 로만 받아요. 부모를 꽉 채워요 */
export function PresomaScene(props: PresomaSceneProps) {
  const { actors, focusPlace, focusSeat, envelope = null, shake = 0, deliverTo = null, onFocusPlace, onFocusSeat } = props;
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const castRef = useRef<Cast | null>(null);
  const controls = useRef<Controls>(NONE);
  const [mode, setMode] = useState({ auto: false, flat: false });
  const [calm, setCalm] = useState(false);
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
    queueMicrotask(() => setCalm(calm));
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
    let auto = false, flat = false, width = 1, height = 1;
    const setView = (next: { auto?: boolean; flat?: boolean }) => {
      auto = next.auto ?? auto; flat = next.flat ?? flat;
      setMode((m) => (m.auto === auto && m.flat === flat ? m : { auto, flat }));
    };
    const seatAt = new T.Vector3();
    const view = (): View => {
      const p = latest.current, place = placeIn(p), seat = p.focusSeat;
      if (!seat) return { place, seat: null };
      if (!cast.position(seat, seatAt)) { const [x, z] = seatOf(seat)!.slot; seatAt.set(x, place!.floor, z); }
      return { place, seat: seatAt };
    };
    const reset = (to: View) => { rig.resetZoom(); setView({ auto: false, flat: false }); rig.startAngle(to); };
    controls.current = {
      turn: (a) => { setView({ auto: false, flat: false }); rig.turn(a, view()); },
      toggleAuto: () => {
        const next = !auto;
        if (flat) rig.startAngle(view());
        setView({ auto: next, flat: false });
      },
      toggleFlat: () => {
        const next = !flat;
        setView({ auto: false, flat: next });
        if (next) rig.flat(); else { rig.resetZoom(); rig.startAngle(view()); }
      },
      home: () => reset({ place: null, seat: null }),
      refocus: () => reset(view()),
    };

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

    // 입력: 끌기 = 회전, 두 손가락 · 휠 = 확대, 누르기 = 캐릭터 또는 장소
    const pointers = new Map<number, [number, number]>();
    let moved = 0, pinch = 0;
    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 1) moved = 0;
      pinch = 0;
    };
    const move = (e: PointerEvent) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 1) {
        if (moved <= 6) return;
        if (flat) setView({ flat: false });
        rig.drag(dx, dy);
      } else {
        const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch && d) rig.zoomBy(pinch / d);
        pinch = d;
        moved = 99;
      }
    };
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || e.type !== "pointerup" || pointers.size || moved > 6) return;
      const rect = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2);
      const p = latest.current, seat = cast.pick(ndc);
      if (seat) { p.onFocusSeat(seat); return; }
      ray.setFromCamera(ndc, camera);
      const id = ray.intersectObjects(venue.hits, false)[0]?.object.userData.place as PlaceId | undefined;
      if (id && id !== placeIn(p)?.id) { p.onFocusSeat(null); p.onFocusPlace(id); }
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); rig.zoomBy(Math.exp(e.deltaY * 0.0012)); };
    const lost = (e: Event) => { e.preventDefault(); renderer.setAnimationLoop(null); setFailed(true); };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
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
      const at = view();
      if (auto && !calm && !at.place && !pointers.size) rig.spin(dt);
      rig.aim(at);
      rig.apply(calm ? -1 : dt);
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
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("webglcontextlost", lost);
      controls.current = NONE;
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
  useEffect(() => { controls.current.refocus(); }, [focusPlace, focusSeat]);

  return (
    <div className={styles.screen}>
      <canvas key={attempt} ref={canvasRef} className={styles.canvas} role="img" aria-label="프리소마 1기 성과공유회 행사장 3D 모형. 끌면 회전하고 휠이나 두 손가락으로 확대해요." />
      <div ref={tagsRef} className={styles.tags} hidden={failed} />
      {failed ? (
        <div className={styles.fail} role="status">
          <p>이 브라우저에서는 3D 섬을 보여 드릴 수 없어요.</p>
          <button type="button" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>3D 로 다시 보기</button>
        </div>
      ) : (
        <div className={styles.turn} role="group" aria-label="3D 모형 회전">
          <button type="button" aria-label="왼쪽으로 돌리기" onClick={() => controls.current.turn(Math.PI / 4)}><TurnIcon /></button>
          <button type="button" aria-label="오른쪽으로 돌리기" onClick={() => controls.current.turn(-Math.PI / 4)}><TurnIcon right /></button>
          <button type="button" aria-pressed={mode.auto} disabled={calm || !!(focusPlace || focusSeat)} onClick={() => controls.current.toggleAuto()}>자동 회전</button>
          <button type="button" aria-pressed={mode.flat} onClick={() => controls.current.toggleFlat()}>평면도</button>
          <button type="button" onClick={() => { controls.current.home(); onFocusSeat(null); onFocusPlace(null); }}>처음</button>
        </div>
      )}
    </div>
  );
}

function TurnIcon({ right }: { right?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={right ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M4 5v6h6" /><path d="M4.6 11a8 8 0 1 1-.4 4" />
    </svg>
  );
}
