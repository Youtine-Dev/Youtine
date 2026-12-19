-- 015_rewards_discover: 루틴 포인트 장부 · 둘러보기 큐레이션 · 주문의 포인트 사용과 이벤트 할인
--
-- 왜 필요한가 (2026-12-19, docs/plans/2026-12-19-apple-ui-ir/):
--   루틴을 마치면 포인트를 받고 상점에서 쓴다(재방문과 수익을 잇는다). 크리에이터·이벤트 플레이리스트를
--   둘러보기 탭에 걸고, 이벤트 플레이리스트의 제품은 할인가로 산다.
--
-- 설계:
--   * point_ledger: 적립·사용을 행으로 남기는 장부. 잔액은 SUM(delta). 고치지 않고 더하기만 한다.
--     (user_id, reason, ref) 유니크가 멱등 키다. 같은 수행을 다시 보내도 두 번 적립되지 않는다.
--       welcome   ref='welcome'                  처음 1회
--       routine   ref='<KST 날짜>:<루틴 id>'      같은 루틴은 하루 한 번
--       streak    ref='streak:<KST 날짜>'         연속 7일마다
--       purchase  ref='<주문 id>'                 결제에 쓴 포인트(음수)
--   * share_features: 둘러보기에 걸 공유(코드 단위). section 은 놓일 칸, concern 은 고민 칩 필터,
--     이벤트면 제목·제휴처·할인율·포인트 배수·기간. 공유를 지우면 같이 사라진다(CASCADE).
--   * orders.points_used: 결제에 쓴 포인트(1P = 1원). total 은 상품 합계 그대로다.
--   * order_items.event_code: 이벤트 할인가로 산 줄의 이벤트(공유 코드). unit_price 는 이미 할인된 값.
--
-- 적용 방법:
--   mysql -h <host> -u <user> -p <database> < db/migrations/015_rewards_discover.sql
--
-- 규칙(001 과 동일): 이 파일을 고치지 말고 다음 번호를 추가한다. 테이블을 DROP 하지 않는다.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS point_ledger (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  user_id     CHAR(36)     NOT NULL,
  -- 양수는 적립, 음수는 사용. 0 은 의미가 없어 막는다.
  delta       INT          NOT NULL,
  reason      ENUM('welcome', 'routine', 'streak', 'event', 'purchase', 'refund') NOT NULL,
  ref         VARCHAR(80)  NOT NULL,
  -- 내역 화면에 보일 짧은 설명(루틴 이름 등)
  memo        VARCHAR(100) NOT NULL DEFAULT '',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_points_ref (user_id, reason, ref),
  KEY idx_points_user_created (user_id, created_at),
  CONSTRAINT fk_points_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_points_delta CHECK (delta <> 0)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS share_features (
  code              CHAR(8)      NOT NULL PRIMARY KEY,
  section           ENUM('event', 'creator', 'concern') NOT NULL,
  -- '뷰티 크리에이터' 처럼 이름 옆에 붙는 역할(표시용)
  creator_role      VARCHAR(30)  NULL,
  -- '트러블' 처럼 고민 칩 필터에 쓰는 값
  concern           VARCHAR(20)  NULL,
  -- 이벤트 제목·제휴처(표시용)
  headline          VARCHAR(60)  NULL,
  partner           VARCHAR(40)  NULL,
  -- 이벤트 제품 할인율(%). NULL 이면 할인 없음.
  discount_pct      TINYINT      NULL,
  -- 이 플레이리스트를 담아 수행하면 받는 포인트 배수
  point_multiplier  TINYINT      NOT NULL DEFAULT 1,
  starts_at         DATETIME     NULL,
  ends_at           DATETIME     NULL,
  sort              SMALLINT     NOT NULL DEFAULT 0,
  active            TINYINT(1)   NOT NULL DEFAULT 1,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_features_section (section, active, sort),
  CONSTRAINT fk_features_share FOREIGN KEY (code) REFERENCES routine_shares (code) ON DELETE CASCADE,
  CONSTRAINT chk_features_discount CHECK (discount_pct IS NULL OR discount_pct BETWEEN 1 AND 70),
  CONSTRAINT chk_features_multiplier CHECK (point_multiplier BETWEEN 1 AND 5)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS points_used INT NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS event_code CHAR(8) NULL;

INSERT INTO schema_migrations (version)
VALUES ('015')
ON DUPLICATE KEY UPDATE version = version;
