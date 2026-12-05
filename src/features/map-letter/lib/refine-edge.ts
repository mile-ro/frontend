/**
 * 누끼 테두리 다듬기. AI 가 작은 해상도로 본 흐릿한 결과를 사진에 맞춰 정리해요.
 * - guidedFilter: 흐릿한 테두리를 사진 속 색이 바뀌는 곳(털 · 옷 가장자리)에 붙여요 (컬러 가이디드 필터, He et al. 2010)
 * - cleanSpecks: 주인공 밖에 떠 있는 작은 얼룩은 지우고, 주인공 안에 뚫린 작은 구멍은 메워요
 */

/**
 * pixels: 사진 RGBA, mask: 주인공일 확률(0~1). 둘 다 같은 크기.
 * 밝기만 보면 회색 고양이 · 회색 바닥처럼 밝기가 비슷한 곳을 못 가르니까, R · G · B 를 따로 봐요.
 * radius 가 클수록 넓게 보고, eps 가 작을수록 사진 경계를 더 강하게 따라가요
 */
export function guidedFilter(pixels: Uint8ClampedArray, mask: Float32Array, width: number, height: number, radius: number, eps: number) {
  const n = width * height;
  const r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    r[i] = pixels[i * 4] / 255;
    g[i] = pixels[i * 4 + 1] / 255;
    b[i] = pixels[i * 4 + 2] / 255;
  }
  const mean = (src: Float32Array) => boxMean(src, width, height, radius);
  const product = (x: Float32Array, y: Float32Array) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = x[i] * y[i];
    return out;
  };
  const mR = mean(r), mG = mean(g), mB = mean(b), mP = mean(mask);
  const rr = mean(product(r, r)), rg = mean(product(r, g)), rb = mean(product(r, b));
  const gg = mean(product(g, g)), gb = mean(product(g, b)), bb = mean(product(b, b));
  const rp = mean(product(r, mask)), gp = mean(product(g, mask)), bp = mean(product(b, mask));

  const aR = new Float32Array(n), aG = new Float32Array(n), aB = new Float32Array(n), c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // 이 둘레의 색 분산(3×3) + eps 를 뒤집어서, 색과 확률이 어떻게 같이 바뀌는지(공분산)에 곱해요
    const vrr = rr[i] - mR[i] * mR[i] + eps, vrg = rg[i] - mR[i] * mG[i], vrb = rb[i] - mR[i] * mB[i];
    const vgg = gg[i] - mG[i] * mG[i] + eps, vgb = gb[i] - mG[i] * mB[i], vbb = bb[i] - mB[i] * mB[i] + eps;
    const cr = rp[i] - mR[i] * mP[i], cg = gp[i] - mG[i] * mP[i], cb = bp[i] - mB[i] * mP[i];
    const i00 = vgg * vbb - vgb * vgb, i01 = vrb * vgb - vrg * vbb, i02 = vrg * vgb - vrb * vgg;
    const i11 = vrr * vbb - vrb * vrb, i12 = vrb * vrg - vrr * vgb, i22 = vrr * vgg - vrg * vrg;
    const det = vrr * i00 + vrg * i01 + vrb * i02;
    aR[i] = (i00 * cr + i01 * cg + i02 * cb) / det;
    aG[i] = (i01 * cr + i11 * cg + i12 * cb) / det;
    aB[i] = (i02 * cr + i12 * cg + i22 * cb) / det;
    c[i] = mP[i] - aR[i] * mR[i] - aG[i] * mG[i] - aB[i] * mB[i];
  }
  const qR = mean(aR), qG = mean(aG), qB = mean(aB), qC = mean(c);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.min(1, Math.max(0, qR[i] * r[i] + qG[i] * g[i] + qB[i] * b[i] + qC[i]));
  return out;
}

/**
 * alpha(0~255)에서 작은 덩어리를 정리해요. 크기는 사진 전체 칸 수에 대한 비율이에요.
 * - 주인공 밖 작은 얼룩(speck 보다 작음) → 지워요
 * - 주인공 안 작은 구멍(hole 보다 작고 사진 가장자리에 안 닿음) → 메워요. 팔과 몸 사이처럼 큰 틈은 그대로 둬요
 */
export function cleanSpecks(alpha: Uint8ClampedArray, width: number, height: number, speck: number, hole: number) {
  const n = width * height;
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  const members = new Int32Array(n);
  for (let start = 0; start < n; start++) {
    if (seen[start]) continue;
    const solid = alpha[start] >= 128;
    // 같은 쪽(주인공 / 배경) 끼리 이어진 칸을 모아요 (상하좌우)
    let top = 0, count = 0, edge = false;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const i = stack[--top];
      members[count++] = i;
      const x = i % width, y = (i - x) / width;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) edge = true;
      const visit = (j: number) => {
        if (seen[j] || (alpha[j] >= 128) !== solid) return;
        seen[j] = 1;
        stack[top++] = j;
      };
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }
    if (solid && count < n * speck) for (let k = 0; k < count; k++) alpha[members[k]] = 0;
    else if (!solid && !edge && count < n * hole) for (let k = 0; k < count; k++) alpha[members[k]] = 255;
  }
}

/** (2r+1)² 칸 평균. 적분 영상으로 한 번에 구해요(가장자리는 있는 칸만 평균) */
function boxMean(src: Float32Array, width: number, height: number, r: number) {
  const W = width + 1;
  const sum = new Float64Array(W * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += src[y * width + x];
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(width, x + r + 1);
      const s = sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0];
      out[y * width + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}
