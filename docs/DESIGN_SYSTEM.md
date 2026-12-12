# 마일로 디자인 시스템 v3.3 (MVP · 크리스마스)

일반 화면은 밝은 바탕 위 유리 면, 지도는 포레스트 그린 밤 지도 위 골드 불빛과 눈, 첫 화면(A01)과 오픈(C05)은 눈 내리는 밤하늘이에요.
CTA는 소나무 그린 알약 하나, 레드는 편지의 포인트에만 써요.

- 기준: Figma `03 MVP UI · Design System` 페이지의 Foundations · Components · `MVP UI v3.3` 섹션, 변수 컬렉션 `Milero`
- 토큰: `src/app/globals.css` (라이트 기본), `src/seasons/christmas/theme.css` (지도 · 밤하늘)
- 화면 스타일은 각 이슈에서 CSS Module로 쓰고, 색 · 모서리 · 그림자는 토큰만 써요(hex 직접 쓰지 않기).

## 1. 화면 테마

| 테마 | 바탕 | 화면 | 코드 |
|---|---|---|---|
| Light | `--bg-gradient` (화이트 → bg 55% → bg-bottom) + 유리 요소 | A02 · A03 · A03-b · A07 · A07-f · A08 · C02 · C04 · C04-b · C06 · C06-s · C07 · C09 · C10-b | 기본 |
| Night Map | 크리스마스 밤 지도 + 위쪽 스크림 + 눈 | C00 · C00-b · C01 · C03 · C03-s · C03-m · C03-n · C08 · C10 | `data-theme="map"` |
| Night Sky | `--sky-gradient` + 눈 | A01 · C05 | `data-theme="sky"` |

- 지도 위 바텀시트 · 모달은 라이트 유리(Glass Strong)로 띄워 읽기를 우선해요. 시트 루트에 `data-theme="light"`.
- 지도에 직접 떠 있는 카운트다운 · 유저 아이콘 · 이름표는 Night Glass를 써요. 토스트는 Light(밝은 화면 · 시트 안) / Night(밤 지도 · 밤하늘 위) 두 가지이고, 그린 자리의 `data-theme` 을 따라가요(`--toast-*`).

## 2. 컬러

라이트 (globals.css)

| 토큰 | 값 | 쓰는 곳 |
|---|---|---|
| `--bg` / `--bg-top` / `--bg-bottom` | `#F8F9FA` / `#FFFFFF` / `#F5F7F6` | 라이트 바탕 그라데이션 |
| `--surface` | `#FFFFFF` | 입력 중(Focused) |
| `--surface-2` | `#EEF2F0` | 봉투 · 사진 스티커 자리 |
| `--fill` | ink 5% | Secondary · Disabled · 시트 안 링크 박스 |
| `--line` | ink 8% | 구분선 |
| `--text` / `--text-sub` / `--text-faint` | `#16201C` / `#5E6964` / `#8A938F` | 글자 |
| `--primary` | `#1F4A3A` | CTA · FAB · 선택 테두리 |
| `--primary-tint` | `#539F6A` 25% | 되돌릴 수 없는 확인(새로 받기) 바탕 |
| `--red` | `#D92D3A` | 입력 커서 · 편지지 스트라이프 · 소인 · 밀랍 봉인 |
| `--green` | `#23855B` | 토스트 완료 체크 |
| `--gold-deep` | `#A87B26` | 관리 링크 열쇠 아이콘 |
| `--paper` · `--paper-line` · `--letter-ink` · `--letter-sub` | `#FFFDF7` · `#EEE5D3` · `#3A2A1E` · `#8C7B66` | 편지지 |

지도 · 밤하늘 (theme.css)

| 토큰 | 값 | 쓰는 곳 |
|---|---|---|
| `--map-ground` / `--map-block` / `--map-road` | `#0F2A20` / `#143528` / `#1D4534` | 밤 지도 땅 · 블록 · 길 |
| `--map-label` | 크림 `#F6EFDF` 45% | 지역 이름 |
| `--gold` | `#F2C063` | 창문 · 가로등 불빛, 카운트다운 숫자 (+ `--gold-glow`) |
| `--lamp` | `#FFC95C` | 마커 뒤 빛 · 새 편지 점 · +N 배지 |
| `--night-glass` / `--night-line` | 그린 `#18261F` 72% / 화이트 14% | 카운트다운 · 유저 아이콘 · 이름표 |
| `--night-surface` | `#12241D` | 지도 위 스티커 자리 |
| `--on-dark` / `--on-dark-sub` / `--on-dark-faint` | `#F3EEE4` / `#A3AAA6` / `#6C7570` | 어두운 바탕 위 글자 |
| `--sky-gradient` | `#0D1A2A` → `#0F2A20` 55% → `#0A1E17` | A01 · C05 바탕 |
| `--dark-red` | `#CF433E` | A01 · C05 CTA (밤하늘에서 `--primary` 를 덮어씀) |
| `--gold-muted` | `#D8B36A` | C05 편지 수 |
| `--glow-green` | `#7FD29A` | 밤 화면 초록: C3 폭죽 · Night 토스트 체크 |
| `--letter-frame-*` | 오브제별 | 편지지-v2 테두리 (쓰기 B5 · 보기 C2 공용, `entities/letter/ui/LetterSheet`) |

규칙
- 버튼 색은 그린 계열뿐이에요. 레드는 버튼에 쓰지 않아요(A01 · C05 CTA만 예외).
- 골드는 밤 지도와 숫자에만. 라이트 화면에서는 아이콘(`--gold-deep`)만.
- 유리 위에 유리를 겹치지 않아요. 유리 시트 안 요소는 `--fill` 로 구분해요.

## 3. 글꼴

UI 는 도스이야기 굵은체(DOSIyagiBoldface, [hurss/fonts](https://github.com/hurss/fonts), MIT · `src/app/fonts`). 굵기가 한 벌이라 제목 · 본문 모두 같은 굵기로 보여요. 편지지 본문은 손글씨(온글잎 언즈체). 16px 미만 입력 금지(iOS 인앱 확대).
편지지 안 글씨(To. · 본문 · From.)만 손글씨 **온글잎 언즈체**(Ownglyph UNZ, `public/fonts/ownglyph-unz.woff2`, `--font-letter`). 원본 TTF 를 글자를 빼지 않고 woff2 로만 바꿨어요(파일 수정은 보이저엑스 사전 허가가 필요해서 서브셋하지 않아요).

| 이름 | 크기/행간 | 굵기 | 쓰는 곳 |
|---|---|---|---|
| Hero | 34/44, -2.5% | 600 | A01 · C05 제목 |
| Display | 26/35, -2% | 600 | 화면 제목 |
| Title | 20/28, -1.5% | 600 | 시트 · 모달 제목, 지도 헤더 |
| Body / Body Medium | 16/24, -0.5% | 400 / 500 | 본문 · 입력 · 목록 제목 |
| Body S | 14/21, -0.3% | 400 | 설명 · 토스트 |
| Label | 13/18, -0.2% | 500 | 입력 라벨 · MY |
| Caption | 12/17 | 400 | 이름표 · 캡션 |
| Count | 30/36, tabular-nums | 600 | 숫자 (카운트다운은 36) |
| Button | 16/22, -0.5% | 600 | 버튼 |
| Letter (Milero/Letter) | 22/28, -0.3% · Ownglyph UNZ | 400 | 편지지 To. · 본문 · From. (`--letter-size` · `--letter-line` · `--letter-tracking`) |

## 4. 버튼 · 입력

| 종류 | 모양 | 규칙 |
|---|---|---|
| Primary | `--primary` + 흰 글자 + `--shadow-primary`, 높이 54, 알약형 | 화면당 하나 |
| Neutral | `--text` 바탕 + 흰 글자 | 시트 · 모달 안 확인 |
| Secondary | `--fill` + `--text` | 나란히 놓는 보조 |
| Destructive | `--primary-tint` + `--primary` 글자 | 되돌릴 수 없는 확인 (관리 링크 새로 받기) |
| Text | 배경 없음, `--text-sub`, 높이 44 | 빠져나가기 |
| Disabled | `--fill` + `--text-faint` | 누르면 이유를 토스트로 |
| FAB | Primary와 같은 그린 알약 + 아이콘 | 밤 지도 위 단 하나의 CTA |

- 입력: Empty = Glass · Focused = `--surface` + 레드 커서 + 그림자 · Disabled = `--fill`. 높이 54, `--r-field`.
- 검색 · 칩 · 지역 목록 카드도 Glass.

## 5. 유리 면 · 시트 · 토스트

| 면 | 값 | 쓰는 곳 |
|---|---|---|
| Glass | `--glass` + `--glass-blur` + 1px `--glass-line` + `--shadow-glass` | 입력 · 검색 · 칩 · 지역 목록 |
| Glass Strong | `--glass-strong` + `--glass-strong-blur` + 1px `--glass-line` + `--shadow-glass-strong` | 바텀시트(윗변 24, 손잡이 36×4) · 모달(폭 311, 모서리 20) · Light 토스트 |
| Night Glass | `--night-glass` + blur 24 + 1px `--night-line` + `--shadow-night-glass` | 카운트다운(모서리 16) · MY · 이름표 · 밤 토스트 |

- 딤은 `--scrim`(40%). C01 방문자 시트는 딤 없이 지도가 비쳐요.
- 토스트: 335×51, 여백 14·16, 간격 10, 모서리 14, 메시지 한 줄, CTA 12px 위, 2.5초. 아이콘은 "완료"일 때만 체크(Light = `--green`, Night = `--glow-green`).

## 6. 지도 · 마커 · 눈

- 밤 지도: `--map-ground` 땅, `--map-block` 블록(모서리 6), `--map-road` 길, `--gold` 창문 불빛과 아래쪽 큰길 가로등. 지역 이름 하나(`--map-label`).
- 위쪽 250px에 `--map-top-scrim` 을 깔아 헤더 · 카운트다운을 읽히게 해요.
- 마커: 흰 테두리 스티커 72(선택 96) + 뒤에 `--lamp` 빛 + Night Glass 이름표. New = 골드 점 · Mine = 골드 이름표 · Unread = 골드 빛이 숨 쉬듯(앱 전체에서 유일한 자동 반복 효과).
- 클러스터: 중심끼리 110px보다 가까우면 묶고, 스티커 세 장 겹침 + `--lamp` +N 배지(100 이상 "99+"). 탭하면 확대. 같은 구 편지는 둘레에 흩어 둬서 최대 줌에서는 다 낱개 핀으로 보여요.
- 폭죽: C3 다 읽음에 들어올 때 한 번(`seasons/ui/Fireworks`, 약 2.6초). 동작 줄이기면 안 보여요.
- 눈: 밤 지도 · A01 · C05 · C1-s · C2 · C3에만, 화면 맨 위 레이어(터치 통과). 작은 눈 46개(2~5px, 투명도 25~80%) + 앞쪽 흐린 눈 6개(7~13px, 35%, blur 3). reduced-motion이면 멈춰요.

## 7. 다이컷 스티커

| 항목 | 규칙 |
|---|---|
| 원본 | 512×512 투명 PNG, 내용은 안쪽 440 안에 |
| 흰 테두리 | 512 기준 12px, 이미지에 굽기 |
| 표시 크기 | 지도 72 · 선택 96 · 목록 48 |
| 그림자 | 라이트 화면 `--shadow-sticker`, 지도는 바닥 그림자(`--night-ground` 90%, blur 5) |

## 8. 문구

- 해요체로 써요. 반기거나 꼭 챙겨야 할 말에는 느낌표를 써도 돼요(예: 「마일로에 오신 걸 환영해요!」). 오류 문구에는 쓰지 않아요.
- 오류는 무엇이 안 됐는지와 다음 행동을 말해요. 사과하지 않아요.
- 빈 지도는 그림 없이 행동을 권해요.
