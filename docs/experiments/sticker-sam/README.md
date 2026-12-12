# 누끼 스티커 실험 사진 (A03-b, PR #97)

누끼 방식을 고를 때 쓴 입력 사진과 결과예요. 실행 코드에는 쓰지 않아요.

- 입력은 긴 변 1024px 로 줄인 사진이에요(파이프라인이 계산에 쓰는 크기). 다시 저장하면서 EXIF(촬영 위치 등)는 지웠어요.
- 정답 마스크는 SAM ViT-B 에 주인공 박스(+필요하면 점)를 주고 만든 뒤 눈으로 검수했어요. 사람이 픽셀로 칠한 것이 아니라 경계에 몇 픽셀 오차가 있어요.
- 팀 실사진 중 사람 얼굴과 이름표가 보이는 2장(야외 셀카, 흰 옷 셀카)은 공개 저장소라 올리지 않았어요. 결과 표에는 그 2장의 수치가 들어 있어요.

## 입력 사진

| 파일 | 주인공(정답 기준) | 출처 |
| --- | --- | --- |
| `photos/01_food.jpg` | 초밥 | [rembg](https://github.com/danielgatis/rembg) `examples/food-1.jpg` |
| `photos/02_lamp.jpg` | 스탠드 조명 | [U-2-Net](https://github.com/xuebinqin/U-2-Net) `test_data/test_images/lamp2_meitu_1.jpg` |
| `photos/03_apple.jpg` | 사과 | [OpenCV](https://github.com/opencv/opencv) `samples/data/apple.jpg` |
| `photos/04_butterfly.jpg` | 나비 | OpenCV `samples/data/butterfly.jpg` |
| `photos/05_plants.jpg` | 주인공이 모호해 정확도 계산에서 뺌 | rembg `examples/plants-1.jpg` |
| `photos/06_dog_person.jpg` | 개 (사람 제외) | [segment-anything](https://github.com/facebookresearch/segment-anything) `notebooks/images/dog.jpg` |
| `photos/07_car_person.jpg` | 자동차 (사람 제외) | rembg `examples/car-1.jpg` |
| `photos/08_tiger.jpg` | 호랑이 | rembg `examples/animal-1.jpg` |
| `photos/09_alpaca.jpg` | 알파카 | U-2-Net `test_data/test_images/0003.jpg` |
| `photos/10_person.jpg` | 사람 | rembg `examples/girl-1.jpg` |
| `photos/g1_sashimi.jpg` | 회 (접시 제외) | 팀 실사진 |
| `photos/g3_dog.jpg` | 강아지 (모자 · 손 · 방석 제외) | 팀 실사진 |
| `photos/g4_macbook.jpg` | 맥북 | 팀 실사진 |

## 결과

| 파일 | 내용 |
| --- | --- |
| `results/stock-1-objects.jpg` | 샘플 01~05, 8가지 방식의 스티커 · IoU · 처리 시간 |
| `results/stock-2-animals-people.jpg` | 샘플 06~10, 같은 형식 |
| `results/team-photos.jpg` | 팀 실사진 3장, 같은 형식 |
| `results/mobilesam-candidates.jpg` | 누른 곳(빨간 점) 하나에 MobileSAM 이 낸 후보 3개와 각 IoU |

방식 이름: `A_deeplab` 현행 · `B_det_touch` 검출 → MagicTouch · `C_u2netp` U²-Netp · `D_sal_touch` 살리언시 → MagicTouch · `E_det_u2netp` 검출 → U²-Netp · `H_det_touch_u2` 검출 → MagicTouch, 없으면 U²-Netp · `G_tap_touch` 누르기 → MagicTouch · `F_isnet` IS-Net.
처리 시간은 데스크톱 headless Chrome, WASM 1스레드 기준이에요. 수치 정리는 PR #97 본문에 있어요.

## 화면 녹화

[사진 6장으로 스티커 만들기 (MP4, 약 41초)](results/sticker-demo.mp4)

목업 서버에서 데스크톱 Chromium을 모바일 화면 크기(390×844)로 설정하고 실제 MobileSAM 모델로 테스트했어요. 사진을 읽는 대기 시간은 일부 잘라냈어요.

- 램프, 사과, 나비, 호랑이, 강아지, 맥북 모두 스티커를 만들었어요. 램프는 받침대가 빠졌어요.
- 호랑이는 다른 곳을 다시 눌렀고, 강아지와 맥북은 후보를 바꿔 각각 방석과 키보드를 제외했어요.
