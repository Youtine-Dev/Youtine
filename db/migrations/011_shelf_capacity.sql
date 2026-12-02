-- 011_shelf_capacity — 선반 제품의 용량·개봉일 → 남은 양 추정·재구매
--
-- 왜 필요한가 (2026-11-18, 요청 1·4 — docs/plans/2026-11-18-store-meds-notify/ 결정 Q3):
--   "다 떨어질 때쯤 알림 + 재구매"를 하려면 얼마나 남았는지 알아야 한다. 남은 양은
--   용량 − (개봉 뒤 그 제품을 쓴 루틴 단계 수행 횟수 × 카테고리별 1회 사용량)으로 **추정**한다
--   (계산은 src/lib/capacity.ts·src/lib/refill.ts — 여기엔 입력값만 둔다).
--
--   capacity_ml : 사용자가 적은 용량(ml·g 구분 없이 숫자). NULL = 모름 → 카테고리 기본값으로 계산.
--                 기본값을 저장하지 않는 이유: 기본값 표를 고치면 모든 사용자에게 바로 반영돼야 하고,
--                 "사용자가 적은 값"과 "추정 기본값"을 화면에서 구분해 보여 줘야 한다(capacityKnown).
--   opened_at   : 이 병을 연 시각. NULL = 모름 → 선반에 담은 시각(created_at)으로 본다.
--                 재구매(POST /api/shelf/refill)가 지금으로 바꿔 "새 병"이 된다 — 옛 수행 기록은
--                 opened_at 이전이라 자연히 세지 않는다(기록을 지우지 않는다).
--
-- 적용 방법:
--   mysql -h <host> -u <user> -p <database> < db/migrations/011_shelf_capacity.sql
--
-- 규칙(001 과 동일): 이 파일을 고치지 말고 다음 번호를 추가한다. 테이블을 DROP 하지 않는다.
-- IF NOT EXISTS — 두 번 적용해도 실패하지 않는다(MariaDB 문법).

SET NAMES utf8mb4;

ALTER TABLE shelf_items
  ADD COLUMN IF NOT EXISTS capacity_ml INT NULL AFTER thumbnail,
  ADD COLUMN IF NOT EXISTS opened_at DATETIME NULL AFTER capacity_ml;

INSERT INTO schema_migrations (version)
VALUES ('011')
ON DUPLICATE KEY UPDATE version = version;
