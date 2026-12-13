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
처리 시간은 데스크톱 headless Chrome, WASM 1스레드 기준이에요. 아래 수치는 워커 도입 전 모델 비교 실험에서 측정했어요.

## 화면 녹화

[분석 도중 누르기와 다른 곳 다시 누르기 (MP4, 16초)](results/sticker-retap.mp4)

워커를 적용한 프로덕션 빌드에서 호랑이 사진으로 확인했어요. 첫 번째 선택에서는 배경이 섞였고, 얼굴을 다시 눌러 호랑이만 골랐어요. 분석 대기 시간을 그대로 담았어요.

[사진 6장으로 스티커 만들기 (MP4, 약 41초)](results/sticker-demo.mp4)

목업 서버에서 데스크톱 Chromium을 모바일 화면 크기(390×844)로 설정하고 실제 MobileSAM 모델로 테스트했어요. 사진을 읽는 대기 시간은 일부 잘라냈어요.

- 램프, 사과, 나비, 호랑이, 강아지, 맥북 모두 스티커를 만들었어요. 램프는 받침대가 빠졌어요.
- 호랑이는 다른 곳을 다시 눌렀고, 강아지와 맥북은 후보를 바꿔 각각 방석과 키보드를 제외했어요.

## 비교한 방식과 정확도

정답 마스크(SAM ViT-B 로 만들고 눈으로 검수)와의 IoU 예요. 1에 가까울수록 정확해요. 사진은 공개 샘플 9장 + 팀 실사진 4장(회, 남자, 강아지, 맥북), 투명 PNG 1장은 모든 방식이 1.00 이라 뺐어요. 누르는 방식의 누른 위치는 정답 마스크의 가장 안쪽 점이에요.

| 방식 | 샘플 9장 | 실사진 4장 | 전체 13장 | 최저 |
| --- | --- | --- | --- | --- |
| 기존 DeepLab v3, 두 번 보기 | 0.658 | 0.389 | 0.575 | 0.00 (실패 3장) |
| 자동 선택: EfficientDet-Lite0 검출 → MagicTouch, 없으면 U²-Netp | 0.961 | 0.585 | 0.846 | 0.00 |
| 누르기 + MagicTouch | 0.893 | 0.623 | 0.810 | 0.25 |
| 누르기 + EfficientSAM-Ti, 후보 중 사용자 선택 | 0.914 | 0.854 | 0.896 | 0.57 |
| 누르기 + MobileSAM fp32, 후보 중 사용자 선택 | 0.955 | 0.930 | 0.947 | 0.77 |
| **누르기 + MobileSAM int8, 후보 중 사용자 선택** | — | **0.928** | **0.947** | **0.78** |
| 누르기 + MobileSAM int8(Conv 포함) | — | 0.462 | 0.660 | 0.18 |

- 자동 선택은 실사진에서 엉뚱한 물체를 골랐어요(식탁 사진 → 흰 용기를 oven 으로, 책상 사진 → 모니터). 그래서 누르기가 필요해요.
- 후보 3개 중 자동으로 하나를 고르는 규칙은 찾지 못했어요. MobileSAM 기준 모델 점수 최고 0.730, 가장 큰 후보 0.786, 사용자 선택 0.947 이에요. 그래서 썸네일로 고르게 했어요.

그 밖에 검토하고 뺀 후보: IS-Net(Apache-2.0, 176MB, 데스크톱 11초), BiRefNet-lite(MIT, 브라우저 WASM 메모리 부족), RMBG-1.4/2.0(비상업 라이선스), imgly 배경 제거 · YOLO(AGPL).

## 걸린 시간

모두 데스크톱 headless Chrome, WASM 1스레드 기준이에요. **실제 폰 · 카카오톡 인앱 브라우저에서는 아직 재지 않았어요.**

모델 단위 (사진 14장 중앙값):

| 모델 | 인코더 (사진마다 1번) | 디코더 (누를 때마다) |
| --- | --- | --- |
| MobileSAM fp32 | 3,984ms | 226ms |
| **MobileSAM int8** | **3,468ms** | **200ms** |
| 참고: EfficientSAM-Ti (전체 처리) | 약 8,700ms | |
| 참고: 기존 DeepLab (전체 처리) | 약 500ms | |
| 참고: IS-Net (전체 처리) | 약 11,000ms | |

3D 화면 통합 전 측정값 (mock 개발 서버, 모바일 화면 크기 390×844)

| 구간 | 시간 |
| --- | --- |
| 사진 고르기 → 사진 다 읽음(모델 로드 포함) | 5.6~6.8초 |
| 누르기 → 스티커 완성 화면 (후보 3개 스티커 만들기 포함) | 0.2~0.8초 |

## 비교 이미지

![MobileSAM 후보 3개](results/mobilesam-candidates.jpg)

![팀 실사진](results/team-photos.jpg)

![샘플 01~05](results/stock-1-objects.jpg)

![샘플 06~10](results/stock-2-animals-people.jpg)
