import * as THREE from "three";

/**
 * 크림 편지 봉투 3D (편지 쓰기 「전달할까요?」 무대 · 섬 요정 포커스가 같이 써요).
 * 크림색 몸 + 접힌 덮개 + 빨간 밀랍 봉인 + 금테. 뒤에 금빛 번짐(glow, 처음엔 안 보여요)
 */
export function buildEnvelope() {
  const envelope = new THREE.Group();
  const paperMat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide });
  const tri = (pts: [number, number][], c: number, z: number) => {
    const s = new THREE.Shape(); s.moveTo(...pts[0]); pts.slice(1).forEach((p) => s.lineTo(...p)); s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), paperMat(c)); m.position.z = z; return m;
  };
  envelope.add(
    new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.03), paperMat(0xfff4e2)),
    tri([[-0.45, 0.3], [-0.45, -0.3], [0.02, 0]], 0xf0dcb8, 0.017),
    tri([[0.45, 0.3], [0.45, -0.3], [-0.02, 0]], 0xf0dcb8, 0.018),
    tri([[-0.45, -0.3], [0.45, -0.3], [0, 0.04]], 0xe8d0a8, 0.019),
    tri([[-0.45, 0.3], [0.45, 0.3], [0, -0.06]], 0xfff8ec, 0.021),
  );
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.03, 28).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8322f, roughness: 0.45 }));
  seal.position.set(0, -0.05, 0.035);
  const sealRim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 32), new THREE.MeshStandardMaterial({ color: 0xf2c063, roughness: 0.3, metalness: 0.4 }));
  sealRim.position.set(0, -0.05, 0.052);
  envelope.add(seal, sealRim);
  // 금빛 번짐: 가운데서 바깥으로 흐려지는 원(테두리가 딱딱하지 않게 그라데이션 그림을 씌워요)
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffc95c, map: softDot(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), glowMat);
  glow.position.z = -0.03;
  envelope.add(glow);
  envelope.traverse((o) => { o.castShadow = true; });
  return { envelope, glowMat };
}

/** 가운데 흰색 → 가장자리 투명 원 그림 */
function softDot() {
  const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

/** 봉투가 쉬는 자리: 카메라 앞 3.5, 화면 아래쪽(기본 NDC y -0.6 = 화면 높이 80%, 「전달할까요?」 봉투 버튼 자리). 섬 포커스는 조금 위(ndcY) */
export function envelopeRestPoint(camera: THREE.Camera, out: THREE.Vector3, ndcY = -0.6) {
  const dir = new THREE.Vector3(0, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
  return out.copy(camera.position).addScaledVector(dir, 3.5);
}

/** 봉투가 쉴 때 크기 (fov 35 카메라 기준) */
export const ENVELOPE_SCALE = 0.5;
