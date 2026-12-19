import * as THREE from "three";

/**
 * 반짝이는 크리스마스 트리: 세 층 초록 원뿔 + 금별 + 빨강 · 금 · 은 장식볼 + 꼬마전구. 키 약 1.75. userData.twinkle(초)로 전구가 반짝여요. 첫 화면 섬 · 마일섬 트리가 같이 써요.
 * 장식볼 · 전구는 userData.ornaments 그룹에 따로 있어요. 마일섬은 별만 단 기본 트리로 시작해 편지 1통이면 장식이 붙어요(마일스톤 「트리 장식」)
 */
export function christmasTree() {
  const g = new THREE.Group();
  const leaf = new THREE.MeshStandardMaterial({ color: 0x1f6b3a, roughness: 0.75, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 10), new THREE.MeshStandardMaterial({ color: 0x6b4228, roughness: 0.9 }));
  trunk.position.y = 0.13;
  g.add(trunk);
  const tiers: [number, number, number][] = [[0.66, 0.62, 0.52], [0.5, 0.54, 0.95], [0.34, 0.46, 1.33]]; // 반지름 · 높이 · 가운데 높이
  for (const [rad, h, y] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 14, 1), leaf);
    cone.position.y = y;
    g.add(cone);
  }
  // 금별(납작한 오각별)
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.07 : 0.17;
    if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const top = new THREE.Mesh(
    new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).center(),
    new THREE.MeshStandardMaterial({ color: 0xf6c443, emissive: 0xf0a020, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.35 }),
  );
  top.position.y = 1.66;
  g.add(top);
  // 장식볼 · 전구: 층마다 원뿔 겉면에 고르게
  const ball = new THREE.SphereGeometry(1, 12, 8), bulbs: THREE.MeshStandardMaterial[] = [];
  const ornaments = new THREE.Group();
  g.add(ornaments);
  g.userData.ornaments = ornaments;
  const COLORS = [0xd23a32, 0xf2c14e, 0xd9dde4, 0xd23a32];
  let n = 0;
  tiers.forEach(([rad, h, y], k) => {
    const count = [9, 7, 5][k];
    for (let i = 0; i < count; i++, n++) {
      const f = 0.18 + ((i * 0.37) % 0.55), a = i * 2.39 + k, r = rad * (1 - f) + 0.02;
      const bulb = n % 3 === 0;
      const mat = bulb
        ? new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc860, emissiveIntensity: 1.2 })
        : new THREE.MeshStandardMaterial({ color: COLORS[n % COLORS.length], metalness: 0.45, roughness: 0.3 });
      if (bulb) bulbs.push(mat);
      const m = new THREE.Mesh(ball, mat);
      m.scale.setScalar(bulb ? 0.035 : 0.05);
      m.position.set(Math.cos(a) * r, y - h / 2 + f * h, Math.sin(a) * r);
      ornaments.add(m);
    }
  });
  g.traverse((c) => { c.castShadow = true; });
  g.userData.twinkle = (t: number) => bulbs.forEach((m, i) => { m.emissiveIntensity = 0.7 + 0.6 * (0.5 + 0.5 * Math.sin(t * 3 + i * 1.7)); });
  return g;
}
