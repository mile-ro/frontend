-- dev 시험 마일섬 정리 (한 마일섬 범위만). 다른 팀원의 dev 데이터는 건드리지 않는다.
-- 실행: docker exec -i infra-postgres-1 psql -U <db 사용자> -d <db> -v ON_ERROR_STOP=1 -v pid="'<public_id>'" -v uids="'{<id>,<id>,...}'" < cleanup-dev-map.sql
--   uids = 시드 직후에 기록한 시험 계정 ID(주인 1명 + 편지 보낸 계정). public_id 와 함께 시드한 사람이 따로 기록해 둔다.
--   F1 은 GET 만 해서 계정을 만들지 않는다. 쓰기 시험(F5 등)은 k6 가 만든 계정 ID 를 스크립트가 직접 기록해 uids 에 더한다(시험 전후 max(user_id) 범위는 다른 사람의 동시 가입이 섞일 수 있어 쓰지 않는다).
-- 기본은 건수만 보여 주고 ROLLBACK 한다(dry-run). 숫자가 예상과 같으면 맨 끝의 ROLLBACK 을 COMMIT 으로 바꿔 다시 실행한다.
BEGIN;
CREATE TEMP TABLE t_map AS SELECT map_id, owner_user_id FROM maps WHERE public_id = :pid::uuid AND name = '부하시험';
CREATE TEMP TABLE t_letter AS SELECT letter_id, sender_id FROM letters WHERE map_id IN (SELECT map_id FROM t_map);
-- 이 시험이 만든 사용자만: 이 마일섬의 주인과 편지 보낸 사람 중, 이 마일섬 밖에 편지·마일섬이 없는 사람
CREATE TEMP TABLE t_user AS
  SELECT u FROM (SELECT owner_user_id AS u FROM t_map UNION SELECT sender_id FROM t_letter) x
  WHERE NOT EXISTS (SELECT 1 FROM letters l WHERE l.sender_id = x.u AND l.map_id NOT IN (SELECT map_id FROM t_map))
    AND NOT EXISTS (SELECT 1 FROM maps m WHERE m.owner_user_id = x.u AND m.map_id NOT IN (SELECT map_id FROM t_map));
-- 안전장치: 지울 사용자가 기록한 시험 계정 목록 안에 있어야 한다 (기존 사용자·세션을 지우지 않는다)
CREATE TEMP TABLE t_ok AS SELECT unnest(:uids::bigint[]) AS u; -- psql 변수는 $$ 블록 안에서 치환되지 않아 테이블로 먼저 받는다
DO $$ BEGIN
  IF (SELECT count(*) FROM t_ok) = 0 OR EXISTS (SELECT 1 FROM t_ok WHERE u IS NULL) THEN RAISE EXCEPTION 'uids 가 비었거나 NULL 을 포함함'; END IF;
  IF EXISTS (SELECT 1 FROM t_user x WHERE NOT EXISTS (SELECT 1 FROM t_ok o WHERE o.u = x.u)) THEN RAISE EXCEPTION '기록한 시험 계정 밖의 사용자가 포함됨'; END IF;
END $$;
SELECT (SELECT count(*) FROM t_map) AS maps, (SELECT count(*) FROM t_letter) AS letters, (SELECT count(*) FROM t_user) AS users;
DO $$ BEGIN IF (SELECT count(*) FROM t_map) <> 1 THEN RAISE EXCEPTION '마일섬이 1개가 아님(이름 부하시험 · public_id 확인)'; END IF; END $$;
DELETE FROM archives WHERE letter_id IN (SELECT letter_id FROM t_letter);
DELETE FROM email_verifications WHERE letter_id IN (SELECT letter_id FROM t_letter);
DELETE FROM character_face_uploads WHERE letter_id IN (SELECT letter_id FROM t_letter);
DELETE FROM deliveries WHERE letter_id IN (SELECT letter_id FROM t_letter);
DELETE FROM letters WHERE letter_id IN (SELECT letter_id FROM t_letter);
DELETE FROM maps WHERE map_id IN (SELECT map_id FROM t_map);
DELETE FROM sessions WHERE user_id IN (SELECT u FROM t_user);
DELETE FROM users WHERE user_id IN (SELECT u FROM t_user);
SELECT (SELECT count(*) FROM users) AS users_after, (SELECT count(*) FROM letters) AS letters_after, (SELECT count(*) FROM maps) AS maps_after;
ROLLBACK; -- dry-run. 확인 후 COMMIT 으로 바꾼다
