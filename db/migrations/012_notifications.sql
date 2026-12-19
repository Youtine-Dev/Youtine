-- 012 — 알림: 알림 설정 · 웹 푸시 구독 · 알림함 (계획서 2026-11-18-store-meds-notify, 요청 9·1·14, 결정 Q4·Q5)
--
-- 적용: mysql -h <host> -u <user> -p <database> < db/migrations/012_notifications.sql
-- 재실행 안전(IF NOT EXISTS · ON DUPLICATE KEY).

SET NAMES utf8mb4;

-- ── 알림 설정 ───────────────────────────────────────────────────────
-- 행이 없으면 꺼짐 — 사용자가 버튼으로 켠 사람에게만 보낸다(권한 요청도 버튼으로만).
-- tz 는 브라우저 Intl 값(IANA 이름). 루틴 시각(로컬 분)·"오늘"·밤 판정이 전부 이 시간대 기준이다.
CREATE TABLE IF NOT EXISTS notification_prefs (
  user_id     CHAR(36)    NOT NULL PRIMARY KEY,
  enabled     TINYINT(1)  NOT NULL DEFAULT 0,
  tz          VARCHAR(64) NOT NULL,
  updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_notify_prefs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ── 웹 푸시 구독 (기기·브라우저마다 1행) ─────────────────────────────
-- endpoint 가 기기를 가른다 — 같은 브라우저가 다시 구독하면 같은 endpoint 라 UNIQUE 로 덮어쓴다.
-- 푸시 서비스가 410/404 를 주면(구독 만료·해지) 발송 쪽이 행을 지운다.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     CHAR(36)     NOT NULL,
  endpoint    VARCHAR(500) NOT NULL,
  p256dh      VARCHAR(200) NOT NULL,
  auth        VARCHAR(100) NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- 마지막으로 푸시가 성공한 시각. NULL 이면 아직 한 번도 안 갔다.
  last_ok_at  DATETIME     NULL,
  UNIQUE KEY uk_push_endpoint (endpoint),
  KEY idx_push_user (user_id),
  CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ── 알림함 ──────────────────────────────────────────────────────────
-- ⭐ UNIQUE(user_id, dedupe_key) 가 "하루 1번"을 보장한다. 스케줄러는 1분마다 같은 판정을 반복하는데,
--    INSERT IGNORE 로 **처음 넣은 1번만** 영향 행 1 → 그때만 푸시를 보낸다(중복 발송 없음).
--    키 예: routine:am:2026-11-18 · refill:<productId>:2026-11-18
CREATE TABLE IF NOT EXISTS notifications (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     CHAR(36)     NOT NULL,
  kind        ENUM('routine', 'refill', 'info') NOT NULL,
  title       VARCHAR(120) NOT NULL,
  body        VARCHAR(255) NOT NULL,
  -- 앱 안 경로만(`/store/…`). 서비스워커가 알림을 누르면 이리로 연다.
  link        VARCHAR(255) NULL,
  dedupe_key  VARCHAR(120) NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at     DATETIME     NULL,
  UNIQUE KEY uk_notifications_dedupe (user_id, dedupe_key),
  -- 알림함 목록(최신순)·안 읽은 수가 사용자별로 훑는다.
  KEY idx_notifications_user_created (user_id, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO schema_migrations (version)
VALUES ('012')
ON DUPLICATE KEY UPDATE version = version;
