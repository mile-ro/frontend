import type * as Ort from "onnxruntime-web/wasm";

/**
 * 누른 곳의 물체를 따는 누끼 모델 (A03-b). 사용자가 사진에서 주인공을 한 번 누르면, 그 점을 감싸는 마스크 후보 3개(작은 부분 → 물체 → 더 큰 범위)를 돌려줘요.
 * - 모델: MobileSAM(Apache-2.0)을 int8 로 줄인 것. 인코더 14.1MB + 디코더 4.7MB 이고 public/models/mobile-sam 에 있어요(만든 방법: scripts/export-mobile-sam.py)
 * - 엔진: onnxruntime-web(MIT) WASM 약 14.8MB 를 jsDelivr 에서 받아요. 한 번 받으면 브라우저가 기억해요
 * - 인앱 브라우저는 SharedArrayBuffer(교차 출처 격리)가 없어서 1스레드로 돌려요
 * - 인코더(사진 한 장에 한 번, 데스크톱 약 3.5초)와 디코더(누를 때마다, 약 0.2초)를 나눠서, 사진을 고르자마자 인코더를 먼저 돌려 둬요
 * - 사진은 이 브라우저 안에서만 처리하고 어디에도 보내지 않아요
 */
const ORT_VERSION = "1.31.1"; // package.json 의 onnxruntime-web 과 같게 맞춰요 (엔진 파일 주소에 써요)
const WASM_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const MODEL_URL = "/models/mobile-sam";
const INPUT = 1024; // 인코더 입력 한 변. 긴 변을 1024 로 줄이고 오른쪽 · 아래를 0 으로 채워요
const MEAN = [123.675, 116.28, 103.53];
const STD = [58.395, 57.12, 57.375];

/** 엔진 · 모델을 받지 못했어요 (대개 인터넷 문제) */
export class SegmenterLoadError extends Error {
  constructor(cause?: unknown) {
    super("배경 지우기 준비를 하지 못했어요", { cause });
    this.name = "SegmenterLoadError";
  }
}

type Engine = { ort: typeof Ort; encoder: Ort.InferenceSession; decoder: Ort.InferenceSession };
let loading: Promise<Engine> | null = null;

function getEngine(): Promise<Engine> {
  loading ??= (async () => {
    const ort = await import("onnxruntime-web/wasm");
    ort.env.wasm.wasmPaths = WASM_URL;
    ort.env.wasm.numThreads = 1;
    const options: Ort.InferenceSession.SessionOptions = { executionProviders: ["wasm"] };
    const [encoder, decoder] = await Promise.all([
      ort.InferenceSession.create(`${MODEL_URL}/encoder.int8.onnx`, options),
      ort.InferenceSession.create(`${MODEL_URL}/decoder.int8.onnx`, options),
    ]);
    return { ort, encoder, decoder };
  })().catch((e) => {
    loading = null; // 다음에 다시 받아 볼 수 있게
    throw new SegmenterLoadError(e);
  });
  return loading;
}

/** 사진 한 장을 모델이 읽은 결과. 누를 때마다 다시 쓰고, 사진을 바꾸면 버려요 */
export type PhotoEmbedding = { tensor: Ort.Tensor; scale: number; width: number; height: number };

/** 사진을 인코더에 넣어요(무거운 쪽, 사진마다 한 번) */
export async function embedPhoto(photo: HTMLCanvasElement): Promise<PhotoEmbedding> {
  const { ort, encoder } = await getEngine();
  const { width, height } = photo;
  const scale = INPUT / Math.max(width, height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new SegmenterLoadError();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const n = INPUT * INPUT;
  const input = new Float32Array(3 * n); // 채운 곳 밖은 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * INPUT + x;
      const p = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) input[ch * n + i] = (px[p + ch] - MEAN[ch]) / STD[ch];
    }
  }
  const out = await encoder.run({ image: new ort.Tensor("float32", input, [1, 3, INPUT, INPUT]) });
  return { tensor: out.image_embeddings, scale, width, height };
}

/** 누른 곳(사진 픽셀 좌표) 하나로 마스크 후보 3개. 값은 「주인공일 확률」(0~1), 크기는 사진과 같아요 */
export async function candidatesAt(embedding: PhotoEmbedding, x: number, y: number): Promise<{ masks: Float32Array[]; scores: number[] }> {
  const { ort, decoder } = await getEngine();
  const { tensor, scale, width, height } = embedding;
  const out = await decoder.run({
    image_embeddings: tensor,
    point_coords: new ort.Tensor("float32", new Float32Array([x * scale, y * scale, 0, 0]), [1, 2, 2]), // 두 번째는 빈 자리 표시(-1)
    point_labels: new ort.Tensor("float32", new Float32Array([1, -1]), [1, 2]),
    mask_input: new ort.Tensor("float32", new Float32Array(256 * 256), [1, 1, 256, 256]),
    has_mask_input: new ort.Tensor("float32", new Float32Array([0]), [1]),
    orig_im_size: new ort.Tensor("float32", new Float32Array([height, width]), [2]),
  });
  const logits = out.masks.data as Float32Array; // [1, 4, H, W]. 0번은 한 장짜리 답이라 빼고 1~3번(여러 장 답)을 써요
  const scores = out.iou_predictions.data as Float32Array;
  const hw = width * height;
  const masks: Float32Array[] = [];
  for (let k = 1; k <= 3; k++) {
    const prob = new Float32Array(hw);
    for (let i = 0; i < hw; i++) prob[i] = 1 / (1 + Math.exp(-logits[k * hw + i]));
    masks.push(prob);
  }
  return { masks, scores: [scores[1], scores[2], scores[3]] };
}

/** A03 에 들어오면 미리 받아 둬요(엔진 + 모델 약 34MB). 데이터 절약 모드 · 실패는 조용히 넘기고, 진짜 만들 때 다시 시도해요 */
export function preloadSegmenter() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  getEngine().catch(() => {});
}
