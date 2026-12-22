# 마일로 프론트엔드 아키텍처 (크리스마스 1:N MVP)

> Next.js 16 (App Router, Cache Components) · TypeScript · TanStack Query · zod
> **지금 상태: 화면·라우트는 대부분 구현됐어요.** 남은 것은 §5의 미확정 항목(카카오 공유창, 시즌 시각 등)과 백엔드 명세 일치 작업이에요. `NEXT_PUBLIC_API_MOCK=1`이면 `shared/api/mock`이 백엔드 대신 응답해요.
> 화면 기준: Figma `커비팀` › 02 Wireframe › **MVP. 크리스마스 1:N 마일섬 (12월 한정)** (12/3 정리본)
> 결정 기준: `.github#21` 관리 링크 (12/2), 서비스명 **마일로** 확정

## 0. MVP 범위

| 들어감 | 빠짐 (MVP 이후) |
|---|---|
| 주인: 닉네임 → 마일섬 생성 → **관리 링크 저장** → 스토리로 초대 | 1:1 거리편지 (보내기·받기·배송 조회·보관함·편지함) |
| 방문자: **공유 링크**로 들어와 로그인 없이 편지 남기기 (닉네임 산타 N) | 매직 링크·이메일 연결 (SES 승인 전) |
| 12/25 0시 일괄 개봉 → 스토리 뷰어 → "편지 N통 도착" 카드로 스토리 공유 | 외부 브라우저 전환 화면 (인앱 그대로 사용) |
| 쿠키 없음 → 관리 링크로 복구, 관리 링크 새로 받기 | 새해 편지 (시즌 종료 팝업에서 안내만) |
| | 한마디 입력과 한마디 카드 (편지 쓰기 흐름 줄이기, §7-⑤). C06-s 는 「편지 N통」 카드로 바꿔서 넣었어요 |

## 1. 화면 ↔ 라우트 ↔ 코드

| Figma | 라우트 | 코드 |
|---|---|---|
| A01 랜딩 (크리스마스) | `/` (정적, 헬스 체크 대상) | `app/(landing)` |
| A02 닉네임 · 마일섬 이름 → A07 내 마일섬 위치 (· 위치 실패 토스트) | `/start` | `features/onboarding` + `entities/sigungu/ui` |
| C00 관리 링크 저장 시트 · C00-b 복사 토스트 | `/map?new=1` | `features/manage-link/ui/ManageLinkSheet` |
| C03 내 마일섬 · C03-s 공유 링크 시트 · C03-m 메뉴 · C03-n 새로 받기 | `/map` | `features/christmas-map`, `share-link`, `manage-link` → 조합은 `app/map/MyMapPage` |
| C09 쿠키 없음 · 관리 링크로 열어 주세요 | `/map`, `/map/open` (세션 없을 때) | `features/manage-link/ui/ManageLinkEntry` |
| C10 관리 링크 진입 + 토스트 · C10-b 옛 링크 | `/m/[token]` → `/map?recovered=1` | `features/manage-link/ui/ManageLinkEntry` (`app/m/[token]/RecoverPage`에서 조합) |
| C01 방문자 마일섬 | `/c/[mapId]` | `features/christmas-map/ui/VisitorMapScreen` |
| 닉네임 → B2 오브제 → B3 사진 → B4 출발 위치 → B5 편지 쓰기(오브제별 편지지) → B6 봉인 → B7 → B7-o | `/c/[mapId]/write` | `features/map-letter` + `entities/sigungu/ui` |
| C05 → C06 → C07 | `/map/open` | `features/christmas-open` |
| C08 시즌 종료 팝업 | `/map` (closesAt 이후 1회) | `features/christmas-map/ui/SeasonEndDialog` |

## 2. 폴더 트리

`.gitkeep`만 있는 폴더는 이슈에서 채울 자리예요. 괄호 안은 들어갈 파일 예시예요.

```
src/
├── app/                       # 라우팅 + feature 조합 (시트·토스트를 언제 띄울지는 여기서만)
│   ├── (landing)/page.tsx     # A01, 정적 (헬스 체크 GET /)
│   ├── start/                 # A02
│   ├── map/                   # C00·C03·C08·C09·C10 토스트 (주인)
│   │   └── open/              # C05~C07 (12/25)
│   ├── c/[mapId]/             # C01 방문자 (noindex)
│   │   └── write/             # 닉네임 → B7-o
│   └── m/[token]/             # 관리 링크 진입 (noindex, no-referrer)
├── features/                  # 서로 import 금지. 폴더마다 README.md에 화면·경계·놓치기 쉬운 경우
│   ├── onboarding/            # api/ ui/      닉네임 → 위치 → 마일섬 생성 (관리 링크 원본 1회 수신)
│   ├── manage-link/           # api/ lib/ ui/ C00·C03-n·C09·C10 (카카오 SDK, 토큰 추출)
│   ├── share-link/            # ui/          C03-s 스토리 카드 + 공유 링크 복사
│   ├── letter-arrival/        # lib/ ui/      A8 편지 도착 팝업 (안 본 편지 표시)
│   ├── christmas-map/         # ui/           C03·C03-m·C01·C08
│   ├── map-letter/            # api/ lib/ ui/ 닉네임·B2~B7·B7-o
│   └── christmas-open/        # api/ ui/      C05·C06·C07
├── entities/
│   ├── christmas-map/         # (model.ts zod 스키마, api.ts useMyMap/useMap) ui/ 지도 렌더러 어댑터, lib/ 마커·오픈 판정
│   ├── sigungu/               # sigungu.json (npm run sync:sigungu, 서버와 같은 코드표), ui/ A07 위치 선택기(주인·방문자 공용), lib/ 검색·가까운 시군구·코드→"부산 해운대구"·거리
│   └── user/                  # (model.ts)
├── seasons/                   # default/ christmas/ newyear/ (토큰·오브제·일정), ui/ 배경 효과·오브제 슬롯
├── analytics/                 # (events.ts 명세, track.ts, PageViewTracker, gtag) — instrumentation-client.ts는 src/ 루트
├── server/                    # (season.ts) 서버에서만 쓰는 것. 백엔드 호출은 하지 않음
└── shared/
    ├── api/                   # (http.ts 같은 출처 /api + Date 헤더 동기화, endpoints.ts)
    ├── query/                 # (query-client.ts, keys.ts)
    ├── config/                # (public-env.ts NEXT_PUBLIC_* 모음)
    ├── lib/                   # (server-clock, copy-text, in-app-browser, story-card)
    └── ui/                    # (ScreenLayout 피그마 5슬롯, LinkBox 링크 구분, Toast, Button, Countdown)
```

## 3. 설계 이유

### 3-1. 관리 링크와 공유 링크
- **관리 링크(주인용, `/m/{토큰}`)**: 원본은 생성·새로 받기 응답에서 한 번만 받아요. 메모리(쿼리 캐시)에만 두고 C00 시트에서 바로 저장하게 해요. 브라우저 저장소에는 넣지 않아요(주인 권한이기 때문이에요). "다시 보기"는 없고 새로 받기만 있어요. 그래서 C07 "다시 저장하기"도 새로 받기 → C00으로 이어져요.
- **공유 링크(친구용, `/c/{mapId}`)**: 언제든 다시 복사할 수 있어요.
- **화면에서 헷갈리지 않게** `shared/ui/LinkBox`가 모양을 고정해요:
  - 관리 링크: 검정 배지와 검정 박스, "관리 링크 · 나만 보관"
  - 공유 링크: 테두리 배지와 회색 박스, "공유 링크 · 친구에게"
  - 버튼 문구도 다르게 써요("카톡으로 나에게 보내기" / "공유 링크 복사").
  - 두 링크가 같이 나오는 곳은 메뉴(C03-m)뿐이고, 항목마다 설명을 붙였어요.
- **토큰 보호**: `/m/[token]`은 `referrer: no-referrer`, GA에는 `/m/[token]`으로 바꿔서 보내요. 화면 기록에도 남기지 않아요.

### 3-2. 인앱 브라우저(인스타·카톡) 대응
| 막히는 것 | 대응 |
|---|---|
| 앱을 끄면 쿠키 소실(iOS 인스타) | 관리 링크 → 새 세션. 쿠키가 없으면 C09에서 **붙여넣기 입력**(인앱에서는 링크를 여는 것보다 쉬움) |
| 카카오 공유창 (인스타 인앱 테스트 중) | `sendLinkWithKakao`가 실패하면 링크 복사로 대체 |
| 클립보드 API | `copyText`: clipboard → execCommand → 실패 시 원문 박스를 길게 눌러 복사(`user-select: all`) |
| 파일 다운로드 | 파일 공유가 되는 브라우저(iOS 인스타·카톡 인앱 등)는 "인스타 스토리에 올리기"로 링크 복사 + 카드 공유창. 안 되는 브라우저(안드로이드 인스타 인앱)는 공유창·내려받기·길게 눌러 저장이 모두 안 돼서(12/7 갤럭시) "크게 보기"로 카드를 화면 가득 띄워 **캡처**(`shared/ui/CaptureView`). C03-s·C06-s 같은 방식 |
| 상·하단 바, 키보드 | `viewport-fit=cover`, `interactive-widget=resizes-content`, safe-area 패딩, 토스트는 하단 CTA 위, 입력 16px(확대 방지) |

### 3-3. 상태 경계
- 서버 데이터(내 마일섬, 남의 마일섬, 개봉 편지, 산타 N)는 TanStack Query가 가져요.
- 방문자가 쓰는 중인 편지와 단계, 시트 상태는 컴포넌트 상태로 둬요. 짧은 흐름이라 전역 상태를 두지 않았어요.
- 개봉 전후 판정은 `serverNow()`(응답 `Date` 헤더 기준)로 화면을 나누고, 본문 차단은 서버가 해요.
- 닉네임 산타 N은 서버가 마일섬 안에서 겹치지 않게 발급해요(동시 작성이나 blue/green 전환 중에도). 풀(25개)을 다 쓰면 중복을 허용해요. 프론트는 받은 값을 보여 주기만 해요(§7-②).

### 3-4. 인프라 (pr-obably-fine/infra)
- Caddy가 `/api/*`는 backend-(blue|green)으로, 나머지는 frontend-(blue|green):3000으로 보내요. 한 번에 한쪽만 살아 있어요.
- 브라우저는 같은 출처 `/api`만 호출해요. Next 서버는 백엔드를 부르지 않아요(컨테이너에 런타임 env가 없어요).
- `deploymentId`(git sha)로 blue/green 전환 직후 옛 탭이 새 서버에 붙으면 하드 리로드해요. 헬스 체크 `GET /`는 정적 랜딩이 받아요.

### 3-5. GA
- 페이지뷰는 `PageViewTracker` 한 곳에서 보내요(`/m/…`, `/c/…`는 패턴으로 바꿔서 보내요).
- 커스텀 이벤트는 `analytics/events.ts`가 명세예요. 주인, 방문자, 12/25 이벤트와 공통 파라미터 `season`, `entry_from`, `in_app`이 있어요. 한국어 용어표와 GA 설정은 [ANALYTICS.md](ANALYTICS.md)에 있어요.
- 이탈 비율(퍼널)도 GA4 탐색 보고서로 봐요. 백엔드 `/api/logs`는 쓰지 않아요(§7-③).

## 4. MVP 흐름 빠짐 확인

Figma MVP 섹션 화면 26개(12/3 오후 기준)가 모두 라우트와 feature에 들어가 있어요. C06-s 는 한마디 대신 「편지 N통」 카드로 넣었어요(FE #13).

| 줄 | 화면 | 라우트 | feature |
|---|---|---|---|
| ① 주인 | A01 | `/` | (landing) |
| | A02 · A07 · A07 위치 실패 토스트 | `/start` | onboarding + sigungu |
| | C00 · C00-b · C03-n | `/map` | manage-link |
| | C03 · C03-m | `/map` | christmas-map |
| | C03-s | `/map` | share-link |
| ② 방문자 | C01 | `/c/[mapId]` | christmas-map |
| | 닉네임 · B2 · B3 · B4 · B5 · B6 · B7 · B7-o | `/c/[mapId]/write` | map-letter + sigungu |
| ③ 12/25 | C05 · C06 · C07 | `/map/open` | christmas-open |
| | C08 | `/map` | christmas-map |
| ④ 쿠키 없음 | C09 | `/map` · `/map/open` | manage-link |
| | C10 · C10-b | `/m/[token]` → `/map?recovered=1` | manage-link |

### ④로 들어오는 길 (Figma 버튼 추가 필요)
쿠키를 잃은 주인은 `/map`을 직접 열지 않아서, 지금 Figma에는 C09로 가는 버튼이 없어요.
- **A01 랜딩 "이미 마일섬이 있어요"** → `/map`. 메인 주소로 다시 들어온 주인용.
- **C01 "내 마일섬이에요 · 관리 링크로 열기"** → `/map`. 스토리에 올린 자기 공유 링크를 인스타 앱을 껐다 켠 뒤 다시 누르면 서버가 주인인지 모르니 방문자 화면(②)이 떠요. 이대로면 자기 마일섬에 편지를 쓰거나 "내 마일섬 만들기"로 새 마일섬을 만들어 옛 마일섬을 잃어요.
- (선택) A02 "이미 마일섬이 있어요" → `/map`. 새로 만들기 직전 마지막 기회.
- 세 버튼 모두 `/map` 하나로 보내면 돼요. 세션이 있으면 C03, 없으면 C09가 떠요.

### Figma에 화면이 없지만 구조에서 처리하는 경우 (각 README에 적어 둠)
- C05 "스토리에 공유하기"는 "편지 N통 도착" 카드예요. 카드 그리기는 C03-s 초대 카드와 같이 쓰므로 `shared/lib/story-card`에 둬요.
- 이미 세션이 있는 사람이 `/start`에 옴 → `/map`
- 쿠키가 있는 주인이 자기 공유 링크로 들어옴 → `/map`
- 없는 mapId → `not-found`
- 오픈(12/25) 이후 방문자가 공유 링크로 들어옴 → 쓰기 막고 안내 (문구 필요)
- 12/25 이전 `/map/open` 직접 진입 → `/map`

## 5. 확정이 필요한 것
1. **API 명세**: 백엔드 명세와 대부분 같고, 다른 5가지는 §7에서 정했어요. 경로는 명세를 따라 `shared/api/endpoints.ts`에 모아요.
2. ~~관리 링크 복구 방식~~ → **정함**: `/m/[token]` 페이지가 `POST /api/milemaps/sessions` `{ token }`을 불러요. 서버가 주인 세션 쿠키를 심고 `milemapId`를 돌려줘요. Caddy `/m/*` 규칙은 필요 없어요.
3. **인스타 인앱에서 카카오 공유창이 뜨는지** (테스트 중). 안 뜨면 C00의 기본 버튼을 "링크 복사"로 바꿔야 해요.
4. ~~방문자 편지 수 상한~~ → **상한 없음**. **스티커(누끼) 처리 위치**(클라이언트인지 서버인지). 사진은 C02에 "사진 1장 (선택) · 16:9"로 들어가 있어요(파일 저장소 E2 필요). 봉인 필수값은 본문·출발 지역이에요.
5. **시즌 시각**: opensAt 12/25 00:00 KST와 closesAt(C08 노출 시점)을 정해야 해요.
6. **지도 엔진**: `entities/christmas-map/ui/MapCanvas`만 교체하면 돼요.
7. **위치 가져오기**: 인앱 테스트 표(Figma) 기준으로 지역 검색이 기본, "내 위치 가져오기"는 보조예요. 인앱에서 팝업 없이 멈추는 경우가 있어서 타임아웃(예: 8초) 뒤 실패 토스트를 띄워요. 지도에는 구 단위만, 서버에는 `sigunguCode`만 보내요.
8. **주인 A07 문구**: 지금 주인 A07의 버튼이 방문자와 같은 "서울 마포구에서 띄우기"예요. 주인은 편지를 띄우는 게 아니라 마일섬 위치를 정하는 거라 "서울 마포구로 정하기" 같은 문구가 맞아 보여요.

## 6. 이슈 나누기 제안

기존 FE 이슈(#1~#13)는 1:1 흐름 기준이라 크리스마스 MVP에 맞게 다시 써야 해요.

| 순서 | 이슈 (가제) | 폴더 | 기존 이슈 |
|---|---|---|---|
| 0 | 공통 기반: http·query·server-clock·시즌·ScreenLayout·LinkBox·Toast | `shared/`, `seasons/`, `server/`, `app/layout` | — |
| 0 | GA 페이지뷰·이벤트 명세 | `analytics/`, `instrumentation-client.ts` | #11 일부 |
| 1 | 닉네임으로 마일섬 만들기 | `features/onboarding` | #1 |
| 2 | 관리 링크 저장·새로 받기·복구·쿠키 없음 | `features/manage-link` | (새로) |
| 3 | 내 마일섬·방문자 마일섬·메뉴·시즌 종료 | `features/christmas-map`, `entities/christmas-map` | (새로) |
| 4 | 스토리 카드와 공유 링크 | `features/share-link` | #5 일부 |
| 4-1 | 위치 선택기 (A07, 주인·방문자 공용) | `entities/sigungu` | (새로) |
| 5 | 방문자 편지 남기기 (봉인 포함) | `features/map-letter` | #2, #4, #5 |
| 6 | 12/25 개봉·스토리 뷰어·"편지 N통" 공유 카드 | `features/christmas-open` | #9 (#13 한마디 카드는 MVP 이후) |

## 7. 백엔드 API 명세와 맞춘 결정 (12/3)

| | 정한 것 | 이유 | 명세에서 바뀌는 것 |
|---|---|---|---|
| ① 지역 | **시군구 코드(5자리)로 주고받아요.** 요청은 `sigunguCode`, 응답의 지역도 코드(+화면용 이름은 있어도 됨) | "중구"는 서울·부산·대구 등 6곳에 있어서 이름은 시·도까지 맞춰야 하고 표기("서울"/"서울특별시")도 어긋나기 쉬워요. 코드는 백엔드 `sigungu.csv`와 같은 표라 변환이 필요 없어요. "내 위치 가져오기"도 기기 안에서 가장 가까운 코드를 찾아서 **좌표를 서버로 보내지 않아요.** 목록이 프론트에 있어서 인앱에서도 검색이 바로 돼요 | 마일섬 만들기·임시 저장·봉인을 코드 기준으로. `GET /api/regions`(시·도 목록, 시군구 목록)는 빼도 돼요 |
| ② 산타 N | **서버가 발급해요.** 편지 초안을 만들 때 응답에 `senderNickname`을 담고, "다시 뽑기"는 서버에 새 닉네임을 요청해요 | 같은 마일섬 안에서 보내는 사람 이름이 겹치면 안 되고, 동시에 쓰는 사람끼리는 프론트가 알 수 없어요 | 초안 만들기 응답에 `senderNickname` 추가, 다시 뽑기 API 추가. 요청의 `senderNickname`은 빼요 |
| ③ 행동 기록 | **GA만 써요.** `/api/logs`는 없어요 | 이탈 비율은 GA4 퍼널로 볼 수 있어요. API 하나와 저장 테이블을 줄여요 | 「이벤트 기록」 제거 그대로 |
| ④ 최근 선택 지역 | **기기 저장소(localStorage)에 코드만** 저장해요 | 방문자는 로그인이 없어서 서버가 "내 편지"를 알기 어렵고, 편의 기능이라 사라져도 괜찮아요 | 「최근 고른 지역 보기」 `GET /api/regions?recent=5` 빼요 |
| ⑤ 한마디 | **MVP에서 뺐어요.** 한마디 카드는 MVP 이후로 미루고, C06-s 스토리 공유는 "편지 N통 도착" 카드 하나로 해요 | 편지 쓰기 흐름을 줄이기로 한 팀 결정과 맞추고, 남의 편지 내용을 스토리에 올리는 일도 피할 수 있어요 | 봉인 필수값은 본문·출발 지역 그대로 |

**명세에서 확인한 것**
- 관리 링크 되찾기: `POST /api/milemaps/sessions` `{ token }` → 세션 쿠키 + `milemapId` (§5-2)
- 사진 주소: 읽기(presigned GET)는 5분, 업로드는 60초만 유효해요. 만료되면 마일섬·편지를 다시 불러와 새 주소를 받아요.
- 12/25 개봉: 「마일섬 보기」 응답의 `pins`(주인일 때만 `letterId` 포함)로 편지 목록을 만들고, 스토리 뷰어에서 한 통씩 `POST /api/letters/{letterId}/open`을 불러요. 다음 편지는 미리 불러 두면 넘길 때 기다리지 않아요.
- C05 "가장 멀리서 온 편지는 제주에서 452km"는 `pins`의 지역 코드와 주인 지역 코드로 프론트가 계산할 수 있어요(①을 코드로 정한 이유 중 하나). `pins`에 지역 코드가 들어 있어야 해요.

