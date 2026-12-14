/** 엔진 · 모델을 받지 못했어요 (대개 인터넷 문제) */
export class SegmenterLoadError extends Error {
  constructor(cause?: unknown) {
    super("배경 지우기 준비를 하지 못했어요", { cause });
    this.name = "SegmenterLoadError";
  }
}

type Result = { kind: "ready" } | { kind: "masks"; masks: Float32Array[] } | { kind: "error"; message: string };

// 한 번에 요청 하나만 보내요. 준비 중에 누른 점은 ready 이후에 전달해요.
export function createSegmenter(photo: HTMLCanvasElement) {
  const { width, height } = photo;
  const scale = 1024 / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new SegmenterLoadError();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const worker = new Worker(new URL("./sam.worker.ts", import.meta.url), { type: "module" });
  let rejectPending: ((error: Error) => void) | undefined;

  function request<T>(message: object, transfer: Transferable[], read: (result: Result) => T) {
    return new Promise<T>((resolve, reject) => {
      rejectPending = reject;
      worker.onerror = (event) => reject(new SegmenterLoadError(event.message));
      worker.onmessage = ({ data }: MessageEvent<Result>) => {
        rejectPending = undefined;
        if (data.kind === "error") reject(new SegmenterLoadError(data.message));
        else resolve(read(data));
      };
      worker.postMessage(message, transfer);
    });
  }

  const ready = request({ pixels, width, height }, [pixels.buffer], () => undefined);
  return {
    ready,
    async candidatesAt(x: number, y: number) {
      await ready;
      return request({ x, y }, [], result => result.kind === "masks" ? result.masks : []);
    },
    close() {
      worker.terminate();
      rejectPending?.(new Error("사진 선택 취소"));
    },
  };
}
