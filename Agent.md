# 에이전트 작업 지침

이 문서는 `CLAUDE.md`의 레포 규칙과 해당 파일이 참조하는 `AGENTS.md`의 Next.js 지침을 정리한 문서예요.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# frontend 규칙

조직 공통 규칙은 [pr-obably-fine/.github CONTRIBUTING.md](https://github.com/pr-obably-fine/.github/blob/main/CONTRIBUTING.md)를 따라요. 이 파일은 그중 이 레포에서 자주 쓰는 것과 프론트 전용 규칙이에요. 둘이 충돌하면 이 파일이 우선이에요.

## 작업 흐름
- 기준 브랜치는 `dev`예요. `main`에서는 직접 작업하지 않아요(멘토 리뷰용).
- 브랜치 이름: `<type>/fe-<이슈번호>-<short-description>` (예: `feat/fe-2-compose-screen`)
- 커밋 메시지: `<type>(<scope>) : <메시지>`. scope는 주로 `web`을 써요. 명령형으로, 마침표 없이 써요.
- PR 제목은 `[FE Feat] …`처럼 이슈 제목 형식을 따르고, 본문에 `Closes #번호`를 넣어요. 변경은 약 400~500줄 이내로 해요.
- PR 전에 `npm run typecheck && npm run lint && npm run build`를 돌려요(CI가 같은 걸 돌려요).

## 구조 규칙 (자세히: docs/ARCHITECTURE.md)
- 레이어 방향은 `app → features → entities → shared`예요. feature끼리는 import하지 않고 `app`에서 조합해요.
- feature 폴더 하나 = 기능 ID(A1, B4 등) = FE 이슈 하나예요. 담당자는 자기 feature 폴더 안에서 작업해요.
- 서버 데이터는 TanStack Query, 저장 전 입력과 시트·단계 같은 화면 상태는 컴포넌트 상태로 둬요. 서버 데이터를 복사해 두지 않아요.
- 백엔드 호출은 `shared/api/http.ts`의 `api`와 `shared/api/endpoints.ts` 경로로만 해요. 응답은 zod 스키마로 검증해요.
- 서버 컴포넌트에서 백엔드를 호출하지 않아요(운영 컨테이너에 런타임 env가 없고, `/api`는 Caddy가 백엔드로 보내요).
- `app/api/*` 라우트를 만들지 않아요(운영에서는 Caddy가 백엔드로 보내 닿지 않아요).
- 시각 비교는 `serverNow()`만 써요. `Date.now()`로 도착 여부를 판단하지 않아요.
- 이벤트는 `analytics/events.ts`에 먼저 추가한 다음 `track()`으로 보내요. URL 토큰은 GA로 보내지 않아요.
- 시군구 데이터는 직접 고치지 않고 `npm run sync:sigungu`로 backend에서 받아요.

## MVP 범위
- 크리스마스 1:N 마일맵만 만들어요. 1:1 거리편지, 이메일·매직 링크, 외부 브라우저 전환은 넣지 않아요.
- 인앱 브라우저(인스타·카톡)에서 그대로 동작해야 해요. 파일 다운로드, 카카오 공유, 클립보드가 막힐 때의 대체 동작을 항상 둬요(docs/ARCHITECTURE.md §3-2).
- 관리 링크와 공유 링크는 `shared/ui/LinkBox` 모양으로만 보여 줘요. 관리 링크 원본은 브라우저 저장소에 넣지 않아요.

## 용어
| 용어 | 뜻 | 코드 |
|---|---|---|
| 마일로 | 서비스 이름 (확정) | |
| 마일맵 | 주인의 크리스마스 지도. 친구 편지가 오브제로 떠 있음 | `ChristmasMap` |
| 공유 링크 | 친구용 `/c/[mapId]`. 스토리에 올림 | `shareUrl` |
| 관리 링크 | 주인용 `/m/[token]`. 쿠키를 잃어도 내 마일맵을 되찾음. 새로 받으면 옛 링크 무효 | `manageUrl` |
| 산타 N | 방문자 자동 닉네임 (서버 발급, 마일맵 안에서 안 겹침) | `senderNickname` |
| 오픈 | 12/25 0시 일괄 개봉 | `opensAt` |
| 시군구 코드 | 5자리 행정 코드. 서버와 지역은 이 코드로만 주고받음 | `sigunguCode` |
