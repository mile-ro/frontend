"use client";

import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/shared/ui";
import styles from "./EnvelopeHero.module.css";

/**
 * 떠 있는 크림 봉투 하나 (#124, C05 「메리 크리스마스」). 편지 쓰기 「전달할까요?」 · 섬 요정 포커스와 같은 3D 봉투예요.
 * 뒤에 금빛이 은은하게 번지고, 누르면 부들부들 떨어요. 3D 를 못 그리면(인앱 · WebGL 꺼짐) 픽셀 봉투로 바꿔요.
 * three 는 이 화면에서만 받아요(dynamic import)
 */
export function EnvelopeHero({ label, small }: { label: string; small?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shakeRef = useRef<() => void>(() => {});
  const [flat, setFlat] = useState(false);
  const [shakes, setShakes] = useState(0);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stop = () => {};
    let cancelled = false;
    void Promise.all([import("three"), import("@/seasons/christmas/envelope-3d")]).then(([THREE, { buildEnvelope }]) => {
      if (cancelled) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { setFlat(true); return; }
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff5df, 0x1d4534, 1.6));
      const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(2, 4, 6); scene.add(key);
      const { envelope } = buildEnvelope(); // 금빛은 뒤의 CSS 번짐으로(3D 원판은 테두리가 딱딱해요)
      scene.add(envelope);
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20); camera.position.set(0, 0, 2.6);
      let shakeT = -1;
      shakeRef.current = () => { shakeT = 0; };
      const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); };
      size();
      const observer = new ResizeObserver(size); observer.observe(canvas);
      let last = 0;
      renderer.setAnimationLoop((time) => {
        const t = time / 1000, dt = Math.min(0.1, t - last); last = t;
        envelope.rotation.set(calm ? 0 : Math.sin(t * 0.9) * 0.12, calm ? 0.2 : Math.sin(t * 0.6) * 0.35, calm ? 0 : Math.sin(t * 1.6) * 0.05);
        envelope.position.y = calm ? 0 : Math.sin(t * 2) * 0.04;
        if (shakeT >= 0) {
          shakeT = Math.min(1, shakeT + dt / 0.6); const fade = 1 - shakeT;
          envelope.rotation.z += Math.sin(shakeT * 70) * 0.16 * fade;
          envelope.position.x = Math.sin(shakeT * 55) * 0.04 * fade;
          if (shakeT >= 1) shakeT = -1;
        }
        renderer.render(scene, camera);
      });
      stop = () => {
        observer.disconnect(); renderer.setAnimationLoop(null);
        scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as InstanceType<typeof THREE.Material>).dispose(); } });
        renderer.dispose();
      };
    }).catch(() => setFlat(true));
    return () => { cancelled = true; stop(); };
  }, []);
  return (
    <button type="button" className={styles.hero} data-small={small || undefined} aria-label={label} onClick={() => { shakeRef.current(); setShakes((n) => n + 1); }}>
      {flat
        ? <span key={shakes} className={styles.flat} data-shake={shakes > 0 || undefined}><PixelIcon name="letter" size={small ? 96 : 132} /></span>
        : <canvas ref={canvasRef} className={styles.canvas} />}
    </button>
  );
}
