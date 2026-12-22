#!/usr/bin/env bash
# F1 을 "한 단계씩" 실행한다. 다음 단계는 사람(또는 감시자)이 회복 기준을 확인한 뒤에 직접 시작한다.
#   scripts/load-test/run-f1.sh <BASE> <mapId> <rate> [MUSIC=0|1] [STEP_S=180] [HOST_IP]
# 환경변수 ENC=identity 로 압축 없는 응답을 받는다(원인 확인용).
# k6 의 종료 코드를 그대로 돌려준다: 0 통과, 99 threshold 실패(관찰용 단계면 "한계 도달"), 그 외는 실행 오류.
# 합격 판정은 MUSIC=0 이고 rate=10 인 실행에만 적용한다.
set -uo pipefail
BASE=${1:?BASE}; MAP=${2:?mapId}; RATE=${3:?rate}; MUSIC=${4:-0}; STEP_S=${5:-180}; HOST_IP=${6:-}
DIR=$(cd "$(dirname "$0")" && pwd); OUT="$DIR/results/$(date +%Y%m%d-%H%M%S)-r$RATE-music$MUSIC"; mkdir -p "$OUT"
echo "=== rate=$RATE/s music=$MUSIC step=${STEP_S}s start=$(date +%T)"
k6 run -q ${HOST_IP:+-e HOST_IP=$HOST_IP -e ALLOWED_HOST_IP=${ALLOWED_HOST_IP:?HOST_IP 를 쓰려면 ALLOWED_HOST_IP 도 같은 값으로 환경변수에 넣어요}} ${ALLOWED_BASE:+-e ALLOWED_BASE=$ALLOWED_BASE} -e BASE="$BASE" -e MAP="$MAP" -e RATES="$RATE" -e MUSIC="$MUSIC" -e STEP_S="$STEP_S" ${ENC:+-e ENC=$ENC} \
  --summary-export "$OUT/summary.json" "$DIR/f1-first-visit.js" > "$OUT/k6.txt" 2>&1
rc=$?
egrep "visit_ms\.|http_req_failed\.|dropped|data_received|✗|✓|level=error" "$OUT/k6.txt" || true
echo "exit=$rc end=$(date +%T) 결과: $OUT"
exit $rc
