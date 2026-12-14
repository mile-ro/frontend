"""MobileSAM 가중치 → 브라우저용 int8 ONNX (public/models/mobile-sam).

A03-b 누끼 스티커가 쓰는 encoder.int8.onnx · decoder.int8.onnx 를 만들어요. 모델이 바뀔 때만 다시 돌려요.

준비:
    git clone --depth 1 https://github.com/ChaoningZhang/MobileSAM   # Apache-2.0, weights/mobile_sam.pt 포함
    pip install -e ./MobileSAM torch timm onnx onnxruntime
실행:
    python scripts/export-mobile-sam.py ./MobileSAM/weights/mobile_sam.pt

- 인코더 입력: [1, 3, 1024, 1024]. 긴 변 1024 로 줄인 사진을 ImageNet 평균 · 표준편차(0~255 기준)로 맞추고 오른쪽 · 아래를 0 으로 채운 것 (lib/sam-segmenter.ts)
- 디코더: 공식 SamOnnxModel, return_single_mask=False → 마스크 4장(0번 한 장짜리 + 1~3번 여러 장짜리)
- int8 은 MatMul · Gemm 가중치만 바꿔요. Conv 까지 바꾸면 정확도가 크게 떨어져요(실험: 평균 IoU 0.947 → 0.660)
"""

import sys
from pathlib import Path

import torch
from mobile_sam import sam_model_registry
from mobile_sam.utils.onnx import SamOnnxModel
from onnxruntime.quantization import QuantType, quantize_dynamic
from onnxruntime.quantization.shape_inference import quant_pre_process

OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "mobile-sam"


class Encoder(torch.nn.Module):
    def __init__(self, sam):
        super().__init__()
        self.sam = sam

    def forward(self, image):
        return self.sam.image_encoder(image)


def main(checkpoint: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT / "tmp"
    tmp.mkdir(exist_ok=True)
    sam = sam_model_registry["vit_t"](checkpoint=checkpoint).eval()

    torch.onnx.export(Encoder(sam), torch.randn(1, 3, 1024, 1024), tmp / "encoder.onnx",
                      input_names=["image"], output_names=["image_embeddings"], opset_version=17, dynamo=False)
    dummy = {
        "image_embeddings": torch.randn(1, 256, 64, 64),
        "point_coords": torch.randint(0, 1024, (1, 5, 2), dtype=torch.float),
        "point_labels": torch.randint(0, 4, (1, 5), dtype=torch.float),
        "mask_input": torch.randn(1, 1, 256, 256),
        "has_mask_input": torch.tensor([1], dtype=torch.float),
        "orig_im_size": torch.tensor([1500, 2250], dtype=torch.float),
    }
    torch.onnx.export(SamOnnxModel(sam, return_single_mask=False), tuple(dummy.values()), tmp / "decoder.onnx",
                      input_names=list(dummy), output_names=["masks", "iou_predictions", "low_res_masks"],
                      dynamic_axes={"point_coords": {1: "n"}, "point_labels": {1: "n"}}, opset_version=17, dynamo=False)

    for name in ("encoder", "decoder"):
        pre = tmp / f"{name}.pre.onnx"
        quant_pre_process(str(tmp / f"{name}.onnx"), str(pre), skip_symbolic_shape=True)
        quantize_dynamic(str(pre), str(OUT / f"{name}.int8.onnx"), weight_type=QuantType.QUInt8, op_types_to_quantize=["MatMul", "Gemm"])
    for f in tmp.iterdir():
        f.unlink()
    tmp.rmdir()
    print("done:", *sorted(p.name for p in OUT.glob("*.onnx")))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python scripts/export-mobile-sam.py <mobile_sam.pt>")
    main(sys.argv[1])
