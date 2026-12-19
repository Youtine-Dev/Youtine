-- 010_store — 인앱 상점: 판매 상품·주문(모의 결제)
--
-- 왜 필요한가 (2026-11-18, 요청 2·3·5 — docs/plans/2026-11-18-store-meds-notify/):
--   선반 재구매·용량 소진 알림이 모두 **상점으로 연결**된다. 도착지가 먼저 있어야 한다.
--   결제는 모의다(Q1) — 버튼을 누르면 주문이 '결제 완료'로 저장될 뿐 돈이 오가지 않는다.
--
-- 설계:
--   * store_items 는 공유 카탈로그(products)의 **부분집합 + 상점 가격**이다(Q2). 상품 정보를
--     복사하지 않고 product_id 로 잇는다 — 재구매 딥링크(/store/<productId>)가 선반 제품 id 를
--     그대로 쓴다. 가격은 화해 값이 아니라 **상점이 정한 시연 가격**이다.
--   * 의약품은 팔지 않는다(Q8) — 약 테이블(013)은 products 와 별개라 여기 올라올 길이 없다.
--   * 장바구니는 테이블이 없다 — 기기별 임시 상태라 localStorage('store-cart')에 둔다.
--   * order_items 는 이름·브랜드·단가를 **스냅샷**한다. 가격이 바뀌거나 상품이 내려가도
--     지난 주문 내역은 그때 값 그대로 보여야 한다. 같은 이유로 product_id 에 FK 를 걸지 않는다
--     (routine_runs.routine_id 와 같은 판단 — CASCADE 면 주문 내역이 소급해서 사라진다).
--
-- 적용 방법:
--   mysql -h <host> -u <user> -p <database> < db/migrations/010_store.sql
--   이어서 시드: db/seeds/003_store_items.sql (상품 목록 — 카탈로그가 다른 서버에서도 같은 파일)
--
-- 규칙(001 과 동일): 이 파일을 고치지 말고 다음 번호를 추가한다. 테이블을 DROP 하지 않는다.

SET NAMES utf8mb4;

-- ── 판매 상품 ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS store_items (
  product_id  CHAR(36)    NOT NULL PRIMARY KEY,
  -- 원 단위 판매가. 결제 금액은 **항상 서버가 이 값으로 다시 계산한다**(클라이언트 가격을 믿지 않는다).
  price       INT         NOT NULL,
  -- 정가 — 할인 표시용. NULL 이면 할인 없음. 판매가보다 커야 의미가 있다(아래 CHECK).
  list_price  INT         NULL,
  -- "150ml"·"50g" 처럼 사람이 읽는 표기. 모르면 NULL(지어내지 않는다).
  capacity    VARCHAR(30) NULL,
  -- 0 이면 진열에서 내린다. 지난 주문은 스냅샷이라 영향이 없다.
  active      TINYINT(1)  NOT NULL DEFAULT 1,
  created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_store_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT chk_store_items_price CHECK (price > 0),
  CONSTRAINT chk_store_items_list_price CHECK (list_price IS NULL OR list_price > price)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ── 주문 ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id          CHAR(36)      NOT NULL PRIMARY KEY,
  user_id     CHAR(36)      NOT NULL,
  -- 모의 결제라 상태는 하나뿐이다. 취소·환불이 생기면 그때 ENUM 을 넓힌다.
  status      ENUM('paid')  NOT NULL DEFAULT 'paid',
  -- 서버가 order_items 로 계산한 합계(원). 클라이언트가 보낸 값이 아니다.
  total       INT           NOT NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- 내 주문 내역이 최신순으로 이 사용자 행만 훑는다.
  KEY idx_orders_user_created (user_id, created_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ── 주문 품목 ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_items (
  order_id    CHAR(36)     NOT NULL,
  -- ⚠️ FK 없음 — 위 머리말 참조. 상품이 지워져도 주문 내역은 남는다.
  product_id  CHAR(36)     NOT NULL,
  qty         SMALLINT     NOT NULL,
  -- 주문 시점 단가(원). 지금 가격이 아니다.
  unit_price  INT          NOT NULL,
  -- 주문 시점 스냅샷. products 와 같은 길이(001_init).
  name        VARCHAR(255) NOT NULL,
  -- 브랜드 미상은 빈 문자열(products 와 같은 규칙).
  brand       VARCHAR(120) NOT NULL DEFAULT '',
  -- 한 주문에 같은 상품은 한 줄 — 수량으로 묶는다. 서버가 중복을 400 으로 막는다.
  PRIMARY KEY (order_id, product_id),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT chk_order_items_qty CHECK (qty BETWEEN 1 AND 10)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO schema_migrations (version)
VALUES ('010')
ON DUPLICATE KEY UPDATE version = version;
