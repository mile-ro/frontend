import type { ImageSegmenter } from "@mediapipe/tasks-vision";

/**
 * 사진에서 주인공(사람 · 동물 · 물건)을 찾아 「얼마나 주인공인지」(0~1)를 픽셀마다 돌려줘요. 배경 지우기(누끼)에 써요.
 * - MediaPipe Image Segmenter(Apache-2.0) + DeepLab v3 모델. 사진은 이 브라우저 안에서만 처리하고 어디에도 보내지 않아요
 * - 처음 「사진」을 누를 때만 받아요(엔진 약 3.4MB + 모델 약 2.8MB, 한 번 받으면 브라우저가 기억해요). 그 전에는 페이지가 무거워지지 않아요
 * - 인앱 브라우저에서 GPU가 막힌 경우가 많아서 CPU로 돌려요(사진 한 장이면 1초 안팎)
 */
const VERSION = "1.3.0"; // package.json 의 @mediapipe/tasks-vision 과 같게 맞춰요 (엔진 파일 주소에 써요)
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite";

/** 엔진 · 모델을 받지 못했어요 (대개 인터넷 문제) */
export class SegmenterLoadError extends Error {
  constructor(cause?: unknown) {
    super("배경 지우기 준비를 하지 못했어요", { cause });
    this.name = "SegmenterLoadError";
  }
}

/**
 * MediaPipe 엔진은 「INFO: Created TensorFlow Lite XNNPACK delegate」 같은 안내를 console.error 로 찍어요.
 * 오류가 아닌데 개발 화면에 빨간 오류로 떠서, 이 「INFO:」 줄만 걸러요. 진짜 오류는 그대로 보여요
 */
const original = console.error;
const filtered = (...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].startsWith("INFO:")) return;
  original(...args);
};

/** 엔진은 처음 만들어질 때 그 순간의 console.error 를 붙잡아 계속 써요. 그래서 만들 때 걸러 주는 쪽을 쥐여 줘요 */
async function quietInfo<T>(run: () => Promise<T>): Promise<T> {
  console.error = filtered;
  try {
    return await run();
  } finally {
    if (console.error === filtered) console.error = original;
  }
}

let loading: Promise<ImageSegmenter> | null = null;

function getSegmenter(): Promise<ImageSegmenter> {
  loading ??= quietInfo(async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    return ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
      runningMode: "IMAGE",
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
  }).catch((e) => {
    loading = null; // 다음에 다시 받아 볼 수 있게
    throw new SegmenterLoadError(e);
  });
  return loading;
}

/**
 * 주인공일 확률 지도. 0번 마스크가 「배경일 확률」이라 1 - 배경 으로 구해요.
 * 돌려주는 크기(width · height)는 모델 출력 크기라 사진 크기와 다를 수 있어요. 쓰는 쪽에서 늘려 그려요
 */
export async function segmentSubject(image: HTMLCanvasElement): Promise<{ data: Float32Array; width: number; height: number }> {
  const segmenter = await getSegmenter();
  const result = await quietInfo(async () => segmenter.segment(image));
  try {
    const background = result.confidenceMasks?.[0];
    if (!background) return { data: new Float32Array(0), width: 0, height: 0 };
    const bg = background.getAsFloat32Array();
    const data = new Float32Array(bg.length);
    for (let i = 0; i < bg.length; i++) data[i] = 1 - bg[i];
    return { data, width: background.width, height: background.height };
  } finally {
    result.close();
  }
}

/** A03 에 들어오면 미리 받아 둬요(엔진 + 모델 약 6MB). 데이터 절약 모드 · 실패는 조용히 넘기고, 진짜 만들 때 다시 시도해요 */
export function preloadSegmenter() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  getSegmenter().catch(() => {});
}
