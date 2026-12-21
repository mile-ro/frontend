# 부하 시험 (dev 전용, 이슈 #162)

운영(milero.kr)에는 쏘지 않아요. 스크립트가 `https://dev.hanmadi.link`(와 localhost)만 허용해요. 결과 해석은 이슈 #162 코멘트를 보세요.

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
dev 는 12/25 전이라 응답이 늘 COLLECTING 이에요. 열리는 순간이 아니라 화면 코드의 재조회 부하(첫 요청 0~2초 분산, 1.5초마다 최대 40번, 1.5초 안에 답이 없으면 끊고 다시)만 재현해요.
