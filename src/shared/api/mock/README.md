# 목업 API (로컬 개발 전용)

백엔드 API가 아직 없을 때 화면부터 만들려고 둔 가짜 서버예요. 화면 코드는 그대로 `api` + `endpoints`를 쓰고, 환경 변수만 켜면 여기서 응답해요. API가 나오면 변수만 끄면 돼요.

```bash
# .env.local
NEXT_PUBLIC_API_MOCK=1
NEXT_PUBLIC_API_MOCK_SCENARIO=default           # default · new-user · no-session · empty
NEXT_PUBLIC_API_MOCK_NOW=2026-12-25T09:00:00+09:00   # 비우면 지금 시각. 이 시각에서 출발해 기기 시계대로 흘러가요 (2026-12-24T23:59:55+09:00 → 0시 전환 확인)
```

`NEXT_PUBLIC_*`는 빌드할 때 값이 들어가요. 바꾼 뒤에는 `npm run dev`를 다시 켜 주세요.

## 들어 있는 것

| 상황 | 내용 |
|---|---|
| `default` | 세션 있음. 내 마일섬 「혜지」(`3f2a8c1e-…`, 마포구, 받은 편지 6통)와 친구 마일섬 「커비」(`8d1b2c3e-…`, 해운대구, 0통) |
| `new-user` | 세션 있음, 내 마일섬 없음 → A02부터 만들기 확인 |
| `no-session` | 쿠키 없음 → 401 `NO_SESSION`, C09 확인. 관리 링크 토큰은 `mock-manage-token` |
| `empty` | 내 마일섬에 편지 0통 → C05 「도착한 편지가 없어요」 |

- 친구 마일섬 `/c/8d1b2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e`에서 편지 쓰기 → 봉인까지 하면 그 마일섬 핀에 바로 떠요.
- 상태(`COLLECTING` · `READY_TO_OPEN` · `OPENED` · `CLOSED`)는 계약서 규칙대로 목업 시각으로 계산해요.
- 응답마다 250ms 늦게 오고, `Date` 헤더가 목업 시각이라 `serverNow()`도 따라가요.
- 개발용 훅: 콘솔에서 `__mockUploadFail = 2` 로 두면 다음 사진 올리기 2번이 403(`UPLOAD_FAILED`)으로 실패해요 (업로드 재시도 확인용).
- **3D 마일맵용** (백엔드 #75 · #78 계약. 기찻길은 프론트가 편지 지역으로 자동으로 만들어서 API가 없어요): 모두 주인 전용이라 세션 없음 401 `NO_SESSION` · 없는 마일맵 404 `MAILBOX_NOT_FOUND` · 주인 아님 403 `NOT_MAILBOX_OWNER`.
  - `GET/PUT /api/milemaps/{id}/landmarks` 장식 배치. 저장하면 통째로 덮어써요. 값이 틀리면 400 `LANDMARK_LAYOUT_INVALID`(저장 안 됨). `default`에는 종류 0·1·2가 놓인 배치가 있고 다른 시나리오는 빈 배치예요.
  - 마일맵 핀에 `arrivedAt`(오픈 12/25 0시 전에는 `null` = 이동 중) · `openedAt`(주인이 처음 연 시각, 친구에게는 항상 `null`)이 들어 있어요(백엔드 #79). 3D 화면은 이렇게 봐요: **기차(이동 중)** = 평소 시각으로 `/map`. **도착한 편지(오브제 · 눈 치움)** = `NEXT_PUBLIC_API_MOCK_NOW=2026-12-25T09:00:00+09:00`로 켜면 주인 `/map`은 먼저 `/map/open`으로 가니, 편지를 모두 연 뒤 `/map`으로 오거나 친구 시점(`/c/<mapId>`, `NEXT_PUBLIC_API_MOCK_SCENARIO=no-session`)으로 봐요. 편지를 모두 연 뒤에는 `openedAt`이 차서 **안 연 편지가 빛나는 모습은 mock으로 볼 수 없어요**.
  - `POST /api/letters/{id}/open` 응답의 `rewardKind`: 처음 열 때 그 편지 출발 지역의 랜드마크 종류(0~3)를 아직 안 받았으면 그 값, 아니면 `null`.
- 메모리에만 저장해서 새로고침하면 처음으로 돌아가요.
- 사진은 실제로 올리지 않아요. `uploadToPresignedUrl`이 `mock-s3://` 주소를 받아 처리하고, 그림 주소는 회색 자리 그림이에요.

## 주의
- 계약서(backend `docs/milemap-api.md`)가 바뀌면 여기도 같이 고쳐요. 목업이 계약서와 다르면 연동할 때 깨져요.
- `envelopeDesign`은 Figma A03 오브제 코드(`ENVELOPE` · `BUNGEOPPANG` · `TREE` · `GIFT`)와 사진 스티커 `PHOTO`를 써요 (`seasons/christmas/objects.ts`).
- 운영 빌드에서는 변수가 없어서 이 폴더 코드가 실행되지 않아요.
