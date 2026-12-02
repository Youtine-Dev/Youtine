-- 009_skin_profile — 피부 타입(하나)·피부 고민(여러 개)을 프로필에 저장 → 루틴 생성 입력
--
-- 왜 필요한가 (2026-11-18, 사용자 요청 12 "내 고민 탭에 피부 타입·고민 저장 → 루틴에 참고"):
--   지금 루틴 입력은 자유 서술 고민(wonder)뿐이라 "지성인데 모공이 고민" 같은 기본 정보를
--   매번 문장에 녹여 써야 했다. 고른 값을 저장해 두고 루틴 프롬프트가 함께 읽는다.
--   계획서: docs/plans/2026-11-18-store-meds-notify/README.md (결정 Q10)
--
-- 값 목록은 코드 한 곳(`src/types/skincare.ts` 의 SKIN_TYPES·SKIN_CONCERNS)에 있다.
--   ENUM 으로 두지 않은 이유: 목록을 고칠 때마다 ALTER 가 필요하고, 서버가 이미 목록 밖 값을
--   400 으로 막는다. 읽을 때도 목록 밖 값은 버린다(옛 값이 남아도 루틴 생성이 막히지 않게).
--
-- 기존 행 호환:
--   둘 다 NULL 허용 — 기존 행은 "아직 안 고름"(NULL)으로 남는다.
--   아직 루틴·고민 없이 피부 타입만 저장하는 사용자는 PATCH /api/profile 이 NOT NULL 칸
--   (wonder·usable_*)을 '' 로 채워 행을 만든다. '' 는 이미 "미입력"으로 읽히는 값이다
--   (이관 데이터 선례 — api/migrate/route.ts).
--
--   skin_type : '건성'·'지성'·'복합성'·'민감성'·'중성' 중 하나. NULL = 미입력
--   concerns  : string[] (예: ["여드름","모공"]). NULL = 한 번도 안 고름, '[]' = 고른 게 없음
--
-- 적용 방법:
--   mysql -h <host> -u <user> -p <database> < db/migrations/009_skin_profile.sql
--
-- 규칙(001 과 동일): 이 파일을 고치지 말고 010 을 추가한다. 테이블을 DROP 하지 않는다.
-- IF NOT EXISTS — 두 번 적용해도 실패하지 않는다(MariaDB 문법).

SET NAMES utf8mb4;

ALTER TABLE skin_profiles
  ADD COLUMN IF NOT EXISTS skin_type VARCHAR(10) NULL AFTER usable_evening,
  ADD COLUMN IF NOT EXISTS concerns JSON NULL AFTER skin_type;

INSERT INTO schema_migrations (version)
VALUES ('009')
ON DUPLICATE KEY UPDATE version = version;
