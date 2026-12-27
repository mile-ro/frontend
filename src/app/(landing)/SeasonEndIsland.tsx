"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createIsland } from "@/entities/christmas-map/island";
import { coastBulbs, halo } from "@/entities/christmas-map/night-lights";
import { MILO_HEIGHT, buildMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";
import { christmasTree } from "@/seasons/christmas/xmas-tree";
import styles from "./SeasonEndLanding.module.css";

/**
 * 시즌 종료 첫 화면 섬: 트리 앞에 마일로 다섯이 나란히 서서 왼쪽부터 차례로 꾸벅 인사해요.
 * - 움직임 줄이기면 인사 · 흔들기 · 섬 떠오르기 없이 서 있기만 해요(불빛만 천천히)
 * - WebGL 을 못 쓰면 아무것도 안 그려요(글자 · 버튼은 그대로)
 */
const HOME = "30170"; // 섬 가운데쯤(대전 서구). 첫 화면(LandingIsland)과 같은 자리예요
const TURN = Math.PI * 0.4; // 섬을 가로로 눕혀 보이게
const TALL = 0.98; // 마일로 키(섬 단위)
const FOV = 26;
const SEEN_W = 5.6, SEEN_H = 5; // 다섯 명과 트리가 잘리지 않으려면 보여야 하는 폭 · 높이(섬 단위)
const TREE = { x: 0.15, z: -0.95, scale: 1.25 };
const BOW_EVERY = 4.4, BOW_FOR = 1.8, BOW_GAP = 0.22; // 인사 간격 · 한 번 숙이는 시간 · 옆 사람과의 차이(초)
/** 왼쪽부터 [옷, x, z]. 가운데가 앞으로 나온 반달 모양이에요 */
const ROW: [MiloOutfit, number, number][] = [
  ["elf", -1.62, 0.35], ["reindeer", -0.84, 0.72], ["santa", 0.02, 0.9], ["snowman", 0.88, 0.72], ["bungeo", 1.66, 0.35],
];

export function SeasonEndIsland() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let r: THREE.WebGLRenderer;
    try {
      r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      canvas.hidden = true;
      return;
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene(), all = new THREE.Group();
    scene.add(all);
    const island = createIsland(HOME, [], { trees: false, calm });
    island.group.rotation.y = TURN;
    all.add(island.group);
    island.animate(0);
    island.group.updateMatrixWorld(true);
    const home = island.anchorOf(HOME);
    const at = home ? island.group.localToWorld(home.clone()) : new THREE.Vector3();
    const land = island.group.children.filter((c) => !c.userData.decor);
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    const put = (o: THREE.Object3D, x: number, z: number) => {
      ray.set(new THREE.Vector3(at.x + x, 9, at.z + z), down);
      o.position.set(at.x + x, ray.intersectObjects(land, true)[0]?.point.y ?? at.y, at.z + z);
      all.add(o);
    };

    const tree = christmasTree();
    tree.scale.setScalar(TREE.scale);
    put(tree, TREE.x, TREE.z);
    const milos = ROW.map(([outfit, x, z]) => {
      const body = buildMilo(outfit);
      body.scale.setScalar(TALL / MILO_HEIGHT);
      body.traverse((c) => { c.castShadow = true; });
      put(body, x, z);
      body.rotation.set(0, -x * 0.12, 0, "YXZ"); // 살짝 가운데를 봐요
      return body;
    });

    const moon = new THREE.DirectionalLight(0xc9d8f2, 1.9);
    moon.position.set(-4, 7, 4);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.normalBias = 0.015;
    Object.assign(moon.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
    const front = new THREE.DirectionalLight(0xffd9b0, 1);
    front.position.set(2, 3, 8);
    scene.add(moon, front, new THREE.HemisphereLight(0x9db8e0, 0xb8742e, 0.95));
    const lamp = new THREE.PointLight(0xffa238, 6, 4.5, 1.4); // 트리 불빛
    lamp.position.copy(tree.position).add(new THREE.Vector3(0, 1, 0.8));
    const star = halo(1.1), glow = halo(2.6, 0.5);
    star.position.copy(tree.position).add(new THREE.Vector3(0, 1.66 * TREE.scale, 0));
    glow.position.copy(tree.position).add(new THREE.Vector3(0, 0.6, 0));
    all.add(lamp, star, glow);
    const bulbs = coastBulbs(island.coastlines, 0.1, 20);
    island.group.add(bulbs.points);

    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
    const look = new THREE.Vector3(at.x, at.y + 0.62, at.z), away = new THREE.Vector3(0, 0.3, 1).normalize();
    const fit = () => {
      const { clientWidth: W, clientHeight: H } = canvas;
      if (!W || !H) return;
      r.setSize(W, H, false);
      cam.aspect = W / H;
      const seen = Math.max(SEEN_W / cam.aspect, SEEN_H); // 가로 기준이되, 세로가 낮으면 더 멀리
      cam.position.copy(look).addScaledVector(away, seen / 2 / Math.tan((FOV * Math.PI) / 360));
      cam.lookAt(look);
      cam.updateProjectionMatrix();
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(canvas);

    const frame = (ms: number) => {
      const t = ms / 1000;
      island.animate(t);
      tree.userData.twinkle?.(calm ? 0 : t);
      bulbs.update(calm ? t * 0.4 : t);
      if (!calm) {
        star.scale.setScalar(1.1 * (1 + 0.07 * Math.sin(t * 2.2)));
        all.position.y = 0.04 * Math.sin(t / 1.1);
        milos.forEach((body, i) => {
          const k = (t + BOW_EVERY - i * BOW_GAP) % BOW_EVERY;
          body.rotation.x = k < BOW_FOR ? Math.sin((k / BOW_FOR) * Math.PI) * 0.42 : 0;
          body.rotation.z = Math.sin(t * 1.5 + i) * 0.03;
        });
      }
      r.render(scene, cam);
    };
    r.setAnimationLoop(frame);
    // 그래픽 연결이 끊겼다 다시 붙으면(앱 전환 등) three 가 그리기를 멈춘 채로 둬서 다시 시작해요
    const restart = () => r.setAnimationLoop(frame);
    canvas.addEventListener("webglcontextrestored", restart);

    return () => {
      watch.disconnect();
      canvas.removeEventListener("webglcontextrestored", restart);
      r.setAnimationLoop(null);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((x) => x.dispose());
      });
      r.dispose();
    };
  }, []);
  return (
    <div className={styles.island} aria-hidden>
      <canvas ref={ref} />
    </div>
  );
}
