"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { PLACES, type PlaceId, type PresomaActor, type SeatCode } from "@/entities/presoma/model";
import { buildVenue } from "../lib/venue";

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

/** 행사장 3D 섬. 카메라 · 라벨 · 캐릭터 표시만 맡고 편지 상태는 props 로만 받아요. 부모를 꽉 채워요 */
export function PresomaScene({ onReady }: PresomaSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; });
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // 그림자를 던지는 것은 모두 고정이라 한 번만 계산해요
    renderer.shadowMap.needsUpdate = true;
    const scene = new THREE.Scene();
    buildVenue(scene, "sans-serif");
    const camera = new THREE.PerspectiveCamera(26, 1, 1, 500);
    camera.position.set(20, 55, 60);
    camera.lookAt(0, 0, -1);
    const resize = () => {
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      camera.aspect = canvas.clientWidth / canvas.clientHeight;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    ready.current?.();
    return () => { observer.disconnect(); renderer.dispose(); };
  }, []);
  return <canvas ref={canvasRef} role="img" aria-label={`프리소마 1기 성과공유회 행사장, 장소 ${PLACES.length}곳`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
}
