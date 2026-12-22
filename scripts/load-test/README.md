# 부하 시험 (dev 전용, 이슈 #162)

운영에는 쏘지 않아요. 스크립트가 `https://dev.hanmadi.link`(와 localhost)만 허용해요. 임시 시험 서버는 실행할 때 `ALLOWED_BASE=<주소>` 환경변수로 넘겨요. 시험 내용과 결과는 [docs/load-test-2026-12-22.md](../../docs/load-test-2026-12-22.md), 이슈 #162를 보세요.

## 준비
- [k6](https://k6.io) 와 Playwright(`npm ci` 후 `npx playwright install chromium`).
- 시험용 마일섬을 dev 에 만들고 public id 를 기록해요(백엔드 저장소의 k6 시드 스크립트). 쓰고 나면 `cleanup-dev-map.sql` 로 그 마일섬만 지워요(기본 dry-run).
- 발생기는 dev 와 같은 VPC 의 임시 EC2 를 권해요(노트북 회선이 병목이 돼요). `HOST_IP` 로 dev 사설 IP 를 넘기려면 `ALLOWED_HOST_IP` 에도 같은 값을 넣어요(레포에는 IP 를 적지 않아요).

## F1 첫 방문 (도착률 단계)
```bash
node scripts/load-test/collect-assets.mjs https://dev.hanmadi.link <mapId>   # assets.json 생성(커밋 안 함)
scripts/load-test/run-f1.sh https://dev.hanmadi.link <mapId> <초당 방문 수> [MUSIC=0|1] [STEP_S=180] [HOST_IP]
ENC=identity scripts/load-test/run-f1.sh ...   # 압축 없는 응답(원인 확인용)
```
종료 코드: 0 통과, 99 기준 미달(관찰용 단계면 "한계 도달").

## F2 0시 재조회
```bash
k6 run -e BASE=https://dev.hanmadi.link -e MAP=<mapId> -e USERS=300 scripts/load-test/f2-reopen.js
```
dev 는 12/25 전이라 응답이 늘 COLLECTING 이에요. 열리는 순간이 아니라 화면 코드의 재조회 부하(첫 요청 0~3초 분산, 3초마다 최대 20번, 3초 안에 답이 없으면 끊고 다시)만 재현해요. 값은 화면 코드(`countdown.ts`)와 같아요. 바꾸기 전 값은 `-e RETRY_MS=1500 -e MAX_RETRY=40 -e JITTER_MS=2000` 으로 재현해요.

## 임시 서버로 운영과 같은 구성을 시험할 때
- 운영과 같은 구성(frontend 2 + backend 2)을 임시 EC2에 띄우고 같은 VPC의 다른 EC2에서 쏴요. 끝나면 둘 다 지워요.
- 사설 이름은 발생기의 `/etc/hosts` 에 넣고 `K6_INSECURE_SKIP_TLS_VERIFY=true ALLOWED_BASE=https://<이름>` 을 함께 넘겨요.
- 시험 전후로 서버가 막 시작했는지(차가운지)를 기록해요. 같은 부하도 결과가 크게 달라져요(보고서 6-5).

## 0시 오픈 화면 전환 (#198, 임시 서버 전용)
주인 N명이 0시에 `/map` 에서 `/map/open` 으로 넘어갈 때 받는 것을 재요. 스크립트는 `https://lt.internal` 만 받아요. 결과는 [docs/load-test-198-open-transition.md](../../docs/load-test-198-open-transition.md).
```bash
k6 run -e BASE=https://lt.internal -e OWNERS=2000 -e LETTERS=4 owners-seed.js > seed.out   # 주인 · 마일섬 · 봉인 편지
grep -o 'OWNER [^"]*' seed.out > owners.txt                                                  # 세션 값이 들어가요(커밋 안 함)
node record-open-transition.mjs https://lt.internal <session> <opensAt ms> > transition.json # 실제 전환 1번 기록
k6 run -e BASE=https://lt.internal -e USERS=50 -e SPREAD=6 [-e ABORT=0] [-e ENC=identity] open-transition.js
```
프론트는 오픈 시각을 코드의 12/25 0시로 봐요. 서버 시계는 옮기지 않고, 임시 DB 의 `opens_at` 과 기록 브라우저가 받는 응답 시각(Date)만 옮겨요.

## 0시 편지 개봉 (#199, 임시 서버 전용)
주인 N명이 `POST /api/letters/{id}/open` 을 동시에 보내요. `owners.txt` 는 위 #198 의 `owners-seed.js` 로 만들고, 열 편지의 `arrived_at` 이 지난 상태여야 해요. 결과는 [docs/load-test-199-letter-open.md](../../docs/load-test-199-letter-open.md).
```bash
k6 run -e BASE=https://lt.internal -e USERS=300 -e SPREAD=6 -e LETTER=0 open-letters.js      # 첫 편지 몰림
k6 run -e BASE=https://lt.internal -e USERS=2000 -e MODE=seq -e READ_S=8 open-letters.js      # 차례로 읽기
k6 run -e BASE=https://lt.internal -e USERS=2000 -e WARM=1 -e LETTER=1 open-letters.js        # 연결을 미리 열어 둔 상태
```
단계마다 아직 안 연 편지(`LETTER`)를 써요. 이미 연 편지를 다시 열면 처음 열 때의 DB 쓰기가 빠져요.
