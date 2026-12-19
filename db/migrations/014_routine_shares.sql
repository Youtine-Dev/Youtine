-- 014_routine_shares: 루틴 공유(공유 코드·링크)
--
-- 왜 필요한가 (2026-12-02, docs/plans/2026-12-02-routine-playlist-share/):
--   내 루틴을 공유 코드·카카오톡 링크로 보내고, 받은 사람이 '따라 하는 루틴'으로 담는다. 인플루언서 루틴을
--   따라 하게 해 홍보 효과를 낸다.
--
-- 설계:
--   * **공유 시점 스냅샷**이다(결정 Q6): 원본 루틴을 고치거나 지워도 공유는 그대로다. 같은 루틴을 다시 공유하면
--     같은 코드의 스냅샷을 갱신한다(앱이 처리). 받은 사람의 복사본은 그 뒤로 독립이다.
--   * code: Crockford base32 8자(40비트, crypto 난수: src/lib/share/code.ts). 1조 개가 넘는 공간이라
--     코드를 넘겨짚어 남의 공유를 찾을 수 없다. 공개 조회는 이 코드로만 한다.
--   * user_id 는 공개 응답에 싣지 않는다. 철회·갱신 권한 확인용.
--   * creator_name: 공유할 때 적은 이름(선택). 계정이 없는 앱이라 그 시점 값을 저장한다.
--   * featured: 인플루언서 공유: 관리자가 SQL 로 켠다(결정 Q5, 화면 없음).
--   * 받은 루틴은 routines 에 `condition = '따라 하기:<code>'` 로 들어간다. 공유마다 저장 단위가 따로라
--     하나씩 지울 수 있다(별도 테이블이 필요 없다).
--
-- 적용 방법:
--   mysql -h <host> -u <user> -p <database> < db/migrations/014_routine_shares.sql
--
-- 규칙(001 과 동일): 이 파일을 고치지 말고 다음 번호를 추가한다. 테이블을 DROP 하지 않는다.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS routine_shares (
  code          CHAR(8)          NOT NULL PRIMARY KEY,
  user_id       CHAR(36)         NOT NULL,
  -- 원본. 원본을 지워도 공유는 남는다(스냅샷): FK 를 걸지 않는다.
  routine_id    CHAR(36)         NULL,
  creator_name  VARCHAR(20)      NULL,
  -- 스냅샷: routines 와 같은 길이
  name          VARCHAR(100)     NOT NULL,
  time_slot     ENUM('am', 'pm') NOT NULL,
  summary       VARCHAR(255)     NOT NULL DEFAULT '',
  -- [{ routineName, estimatedTime, usingProduct, howToUse, tips, warning }]: routine_steps 와 같은 검증을 거친 값
  steps         JSON             NOT NULL,
  -- 담은 사람 수(같은 사람이 다시 담으면 세지 않는다): 공유 화면의 "N명이 담았어요"
  copies        INT              NOT NULL DEFAULT 0,
  featured      TINYINT(1)       NOT NULL DEFAULT 0,
  created_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- 철회. 철회된 코드는 없는 코드와 같은 404 다.
  revoked_at    DATETIME         NULL,
  -- 내 루틴의 진행 중 공유를 찾는다(다시 공유하면 같은 코드 갱신)
  KEY idx_shares_owner_routine (user_id, routine_id),
  CONSTRAINT fk_shares_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO schema_migrations (version)
VALUES ('014')
ON DUPLICATE KEY UPDATE version = version;
