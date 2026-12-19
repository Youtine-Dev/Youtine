-- 013 — 바르는 약(외용 의약품) 등록 → 루틴 수행 중 약 단계 (계획서 2026-11-18-store-meds-notify, 요청 11)
--
-- 왜 이 모양인가 (사용자 결정 2026-11-18):
--   * 약 데이터는 식약처 의약품 제품 허가정보(공공데이터) 검색으로 고르거나 **사용자가 직접 적는다**.
--     공용 약 카탈로그 테이블을 두지 않는다 — 출처 없는 약 정보를 우리 DB 에 쌓지 않는다.
--     검색으로 골랐으면 품목기준코드(item_seq)·주성분 **이름만** 같이 남긴다(효능·용법 문구는 저장하지 않는다).
--   * 표시는 이름·성분·의사 지침만. 루틴(AI 생성)은 건드리지 않고, 수행 화면이 실행 시점에
--     약 단계를 끼운다(결정 Q7) — 그래서 루틴을 다시 만들어도 약 설정이 남는다.
--   * position: 루틴의 어디에 끼울지 사용자가 고른다. 바르는 순서를 앱이 정하지 않는다.
--       after_cleanse      세안 직후(클렌징 계열 단계 뒤)
--       before_moisturize  보습 전(첫 크림·로션 계열 단계 앞)
--       last               마지막(기본) — 위 둘을 루틴에서 못 찾을 때도 여기로 간다
--   * instructions: 사용자가 적은 의사·약사 지침 원문(화면 상한 500자 — src/api/meds.ts MED_LIMITS).
--   * start_date·end_date: 바르는 기간(포함). NULL = 제한 없음.
--
-- 적용: mysql -h <host> -u <user> -p <database> < db/migrations/013_medications.sql
-- 규칙(001 과 동일): 이 파일을 고치지 말고 다음 번호를 추가한다. DROP 하지 않는다. 재실행 안전(IF NOT EXISTS).

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS user_medications (
  id              CHAR(36)     NOT NULL PRIMARY KEY,
  user_id         CHAR(36)     NOT NULL,
  condition_name  VARCHAR(40)  NULL,
  drug_name       VARCHAR(120) NOT NULL,
  rx_otc          ENUM('rx', 'otc', 'unknown') NOT NULL DEFAULT 'unknown',
  item_seq        VARCHAR(20)  NULL,
  -- string[] — 검색으로 고른 경우의 주성분 이름. 직접 입력이면 NULL.
  ingredients     JSON         NULL,
  use_am          TINYINT(1)   NOT NULL DEFAULT 0,
  use_pm          TINYINT(1)   NOT NULL DEFAULT 0,
  position        ENUM('after_cleanse', 'before_moisturize', 'last') NOT NULL DEFAULT 'last',
  instructions    TEXT         NULL,
  start_date      DATE         NULL,
  end_date        DATE         NULL,
  active          TINYINT(1)   NOT NULL DEFAULT 1,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- 목록·수행 화면이 사용자별로 등록순을 훑는다.
  KEY idx_user_medications_user (user_id, created_at),
  CONSTRAINT fk_user_medications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO schema_migrations (version)
VALUES ('013')
ON DUPLICATE KEY UPDATE version = version;
