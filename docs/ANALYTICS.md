# GA4 용어표와 설정 (milero.kr 운영)

이벤트 명세의 원본은 `src/analytics/events.ts`예요. 아래 발생 조건은 2026-12-23에 `track()` 호출 코드를 읽고 확인했어요. 이벤트나 `utm_source`를 바꾸면 이 문서도 함께 고쳐요.

## 1. 이벤트

### 서비스 이벤트 (코드에서 보내요)

| 이벤트 이름 | 한국어 표기 | 실제 발생 조건 | 코드 |
|---|---|---|---|
| `map_create_start` | 마일섬 만들기 시작 | 이름을 쓰고 「다음」을 처음 누를 때 (화면 진입이 아니에요) | `app/start/StartFlow.tsx` |
| `map_create_done` | 마일섬 만들기 완료 | 서버에서 마일섬 생성이 성공했을 때 | `app/start/StartFlow.tsx` |
| `share_link_share` | 공유 링크 공유 | 메뉴에서 링크를 복사했거나, 공유 화면의 버튼 동작이 끝났을 때. 무엇을 했는지는 `method`로 봐요 | `app/map/MyMapPage.tsx`, `features/share-link/ui/ShareScreen.tsx` |
| `manage_link_copy` | 관리 링크 저장 | 관리 링크를 복사했거나(`copy`), 첫 안내에서 카톡으로 보냈다고 눌렀을 때(`kakao`) | `app/map/MyMapPage.tsx`, `app/map/open/OpenPage.tsx` |
| `manage_recover` | 관리 링크로 되찾기 시도 | 관리 링크로 열기의 결과가 나왔을 때. 실패도 세요(`ok=false`) | `app/m/[token]/RecoverPage.tsx`, `app/map/MyMapPage.tsx` |
| `visit_map` | 마일섬 방문 | 공유 링크(`/c/…`)에서 마일섬을 불러왔을 때 화면마다 한 번. 주인이 열어도 세요(`is_owner=true`). 편지를 쓸 수 있는 때인지는 `write_available`로 봐요(주인이거나 마감 뒤면 `false`) | `app/c/[mapId]/VisitorMapPage.tsx` |
| `letter_write_tap` | 편지 쓰기 버튼 누름 | 「편지 쓰기」를 화면마다 처음 눌렀을 때 한 번. 「이미 마일섬이 있어요」 창보다 먼저 세요 | `app/c/[mapId]/VisitorMapPage.tsx` |
| `letter_start` | 편지 쓰기 시작 | 편지 초안이 열렸을 때 한 번 (글자를 쓰기 전이에요) | `app/c/[mapId]/write/WriteFlow.tsx` |
| `letter_step` | 편지 쓰기 단계 도달 | 쓰기 화면의 각 단계가 실제로 처음 보였을 때 한 번씩. 뒤로 갔다 와도 다시 세지 않지만, 새로고침하면 다시 세요. 단계는 `step`으로 봐요 | `app/c/[mapId]/write/WriteFlow.tsx` |
| `letter_object_action` | 오브제 단계 행동 | 옷 고르기, 사진 고르기, 다음 누르기, 저장 실패를 `action`별로 처음 한 번 | `app/c/[mapId]/write/WriteFlow.tsx` |
| `letter_seal_action` | 전달 단계 행동 | 덜 누르고 손을 뗐을 때(처음 한 번), 봉인 요청을 보낼 때마다, 요청이 실패할 때마다 | `app/c/[mapId]/write/WriteFlow.tsx`, `features/map-letter/ui/SealStep.tsx` |
| `letter_sent` | 편지 전송 | 서버에서 편지 봉인이 성공했을 때. 이미 봉인돼 있던 편지도 세고 `seal_result`로 나눠요 | `app/c/[mapId]/write/WriteFlow.tsx` |
| `bgm_toggle` | 배경음악 켜기·끄기 | 소리 버튼을 눌렀을 때. 저절로 재생된 건 세지 않아요 | `VisitorMapPage.tsx`, `MyMapPage.tsx` |
| `open_view` | 12/25 도착 화면 보기 | 열 수 있는 상태의 `/map/open`이 떴을 때 한 번 | `app/map/open/OpenPage.tsx` |
| `letter_open` | 편지 열기 | 12/25 처음 읽기에서 편지 한 통이 열릴 때마다. 지도에서 다시 보기는 세지 않아요 | `features/christmas-open/ui/LetterPopup.tsx` |
| `open_all_read` | 편지 모두 읽음 | 처음 읽기를 끝까지 마쳤을 때 | `app/map/open/OpenPage.tsx` |
| `story_share` | 12/25 자랑하기 공유 | 12/25 자랑하기 화면의 공유 동작이 끝났을 때 | `features/share-link/ui/ShareScreen.tsx` |

`method` 값: `kakao` 카카오톡 · `copy` 링크 복사 · `story_link` 인스타용 링크 복사 · `story_card` 카드 공유창 · `story_video` 영상 공유창 · `story_capture` 카드 크게 보기(캡처용) · `share_sheet` 기기 공유창

`step` 값(순서대로): `object` 오브제 고르기 · `nickname` 닉네임 · `location` 보내는 지역 · `compose` 본문 쓰기 · `seal` 전달. `face` 얼굴 넣기는 고른 사람만 거쳐서 퍼널 단계에는 넣지 않아요. `sticker`는 지금 들어가는 길이 없어서 0건이 정상이에요.

`action` 값은 이벤트 이름과 함께 봐요.
- `letter_object_action`: `outfit` 옷 고름 · `face_pick` 얼굴 사진 고름 · `continue` 다음 누름 · `save_error` 저장 실패
- `letter_seal_action`: `early_release` 덜 누르고 뗌 · `submit` 봉인 요청 · `error` 요청 실패

`me_state` 값: `has_map` 내 마일섬 있음 · `no_map` 없음 · `pending` 확인 중 · `unknown` 확인 실패

`seal_result` 값: `accepted` 새로 봉인됨 · `already_sealed` 앞선 요청이 이미 성공함

알아 둘 점: 새로 받은 관리 링크를 카톡으로 저장하면 `manage_link_copy`가 나가지 않아요(`closeRenewed`가 복사만 세요). 그래서 관리 링크 저장 수는 실제보다 적을 수 있어요.

### 기본 이벤트

| 이벤트 이름 | 한국어 표기 | 발생 조건 |
|---|---|---|
| `page_view` | 페이지 조회 | 경로가 바뀔 때마다. 자동 수집이 아니라 `PageViewTracker`가 토큰을 가려서 보내요 |
| `session_start` | 세션 시작 | 새 세션 시작 (GA4 자동) |
| `first_visit` | 최초 방문 | 해당 브라우저의 첫 방문 (GA4 자동) |
| `user_engagement` | 화면 체류 | 페이지가 화면에 활성 상태로 표시됨 (GA4 자동) |
| `scroll` | 90% 스크롤 | 페이지 세로 길이의 90% 도달 (향상된 측정) |
| `form_start` | 입력 양식 작성 시작 | 양식과의 첫 상호작용 (향상된 측정) |
| `form_submit` | 입력 양식 제출 | 양식 제출 (향상된 측정) |

## 2. 채널 그룹 `마일로 유입경로`

GA4 `관리 > 데이터 표시 > 채널 그룹`에 있어요. 위에서부터 먼저 맞는 규칙이 적용돼요.

| 순서 | 채널 | 소스 조건 |
|---:|---|---|
| 1 | 내부 테스트 | 정규식 `^(dev\|kyle_test)$` |
| 2 | 인스타그램 | 정규식 `^(instagram\|ig\|l\.instagram\.com)$` |
| 3 | 카카오톡 공유 | `kakao` |
| 4 | 링크 복사 공유 | `copy` |
| 5 | 기기 공유창 | `share_sheet` |
| 6 | 검색 | 정규식 `^(google\|m\.naver\.com)$`, 매체 `^(organic\|referral)$` |
| 7 | 기타 SNS | 정규식 `^(threads\|facebook\.com\|m\.facebook\.com\|l\.facebook\.com\|lm\.facebook\.com)$` |
| 8 | 직접 접속 | `(direct)` |
| 9 | 유입 확인 불가 | `(not set)` |

맞는 규칙이 없으면 `Unassigned`로 나와요. `utm_source` 값은 `features/share-link/lib/with-source.ts`가 붙여요.

## 3. 어디서 보나요

- **유입경로**: 보고서의 `트래픽 획득`. 기본 측정기준이 `세션 마일로 유입경로`예요. 원래 값도 보려면 표의 `+`에서 `세션 소스/매체`를 더해요.
- **단계별 이탈**: 탐색의 `마일로 단계별 이탈`. 두 탭 모두 유입경로별로 나뉘어요.
  - `친구: 편지`: `visit_map`(`is_owner=false`) → `letter_start` → `letter_sent`
  - `주인: 만들기`: `map_create_start` → `map_create_done` → `share_link_share`
- **맞춤 측정기준** (2026-12-18 등록): 공유 방법 `method`, 사진 첨부 `has_photo`, 인앱 여부 `in_app`, 주인 여부 `is_owner`, 지도 지역 `sido`, 첫 진입 화면 `entry_from`
- **맞춤 측정기준** (2026-12-23 등록): 편지 단계 `step`, 편지 행동 `action`, 내 마일섬 보유 `me_state`, 편지 쓰기 가능 `write_available`, 봉인 결과 `seal_result`
- **이메일 알림** (홈의 `모든 통계 보기 > 관리`, 1시간마다 확인, 2026-12-23 등록)
  - `[긴급] 편지 전송·섬 만들기가 멈춤`: 주요 이벤트(`letter_sent`, `map_create_done`, `share_link_share`) 합계가 1건 이하. 편지 접수가 끝나는 12/25 0시에는 꺼요
  - `[긴급] 사이트 접속이 끊김`: 페이지뷰가 5회 이하
  - 새벽 2~7시에는 방문이 적어서 장애가 아니어도 울릴 수 있어요. GA 집계가 늦어서 서버 모니터링을 대신하지 못해요

## 4. 이벤트 이름은 한글로 바꾸지 않아요

바꾼 뒤의 데이터에만 적용돼서 과거 데이터와 끊겨요. 주요 이벤트 지정도 풀려요. ([공식 문서](https://support.google.com/analytics/answer/10085872))
