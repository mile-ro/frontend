import * as T from "three";

/**
 * 밤 마일섬의 불빛. 첫 화면 섬(LandingIsland)이 써요.
 * 조명 계산이 없는 것들이라 폰에서도 거의 공짜예요
 * - halo: 전구 둘레에 사진처럼 번지는 빛 무리(Sprite)
 * - coastBulbs: 해안선을 따라 두른 꼬마전구 줄(Points 하나). 하나씩 따로 반짝여요
 */
let shared: T.CanvasTexture | null = null;
function glowTexture() {
  if (shared) return shared;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,236,190,1)");
  r.addColorStop(0.12, "rgba(255,196,110,.85)");
  r.addColorStop(0.4, "rgba(255,150,50,.28)");
  r.addColorStop(1, "rgba(255,130,40,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  shared = new T.CanvasTexture(c);
  shared.colorSpace = T.SRGBColorSpace;
  return shared;
}

export function halo(size: number, opacity = 1) {
  const sprite = new T.Sprite(new T.SpriteMaterial({ map: glowTexture(), blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  sprite.scale.setScalar(size);
  sprite.renderOrder = 3;
  return sprite;
}

const PALETTE = [[1, 0.86, 0.55], [1, 0.86, 0.55], [1, 0.86, 0.55], [1, 0.38, 0.3], [0.45, 1, 0.6]];

/** step: 전구 사이 거리(섬 좌표), size: 전구 크기(px, 화면 배율 곱하기 전) */
export function coastBulbs(coastlines: T.Vector3[][], step: number, size: number) {
  const positions: number[] = [], tints: number[] = [], phases: number[] = [];
  for (const line of coastlines) {
    let carry = 0; // 짧은 해안 조각마다 전구가 몰리지 않게 남은 거리를 다음 조각으로 넘겨요
    for (let i = 0; i < line.length; i++) {
      const a = line[i], b = line[(i + 1) % line.length], length = a.distanceTo(b);
      let t = carry;
      for (; t < length; t += step) {
        const p = a.clone().lerp(b, t / length);
        positions.push(p.x, p.y + 0.035, p.z);
        tints.push(...PALETTE[(positions.length / 3) % PALETTE.length]);
        phases.push(Math.random() * 6.28);
      }
      carry = t - length;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("tint", new T.Float32BufferAttribute(tints, 3));
  geometry.setAttribute("phase", new T.Float32BufferAttribute(phases, 1));
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, size: { value: size * Math.min(devicePixelRatio, 1.5) } },
    vertexShader: `attribute vec3 tint;attribute float phase;uniform float time;uniform float size;varying vec3 vTint;varying float vGlow;
      void main(){vTint=tint;vGlow=.55+.45*sin(time*1.6+phase);gl_PointSize=size*(.8+.4*vGlow);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 vTint;varying float vGlow;
      void main(){float d=length(gl_PointCoord-.5);float core=smoothstep(.13,.04,d);float glow=pow(smoothstep(.5,.0,d),2.)*.9;
        float a=clamp(core+glow*vGlow,0.,1.);gl_FragColor=vec4(vTint*(core*1.3+glow*vGlow),a);}`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
  const points = new T.Points(geometry, material);
  points.renderOrder = 3;
  return { points, update: (seconds: number) => { material.uniforms.time.value = seconds; } };
}
