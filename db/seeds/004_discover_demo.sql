-- 004_discover_demo: 둘러보기 탭 시연 데이터(가상 크리에이터 · 이벤트 플레이리스트)
--
-- ⚠️ 크리에이터와 제휴처는 **가상**이다. 실존 인물·브랜드 제휴를 뜻하지 않는다.
--    화면(둘러보기)에도 '시연용 데이터' 안내가 붙는다. 실제 제휴가 생기면 이 파일이 아니라
--    운영 도구로 share_features 를 관리한다.
--    크리에이터에 의료 직함(의사·간호사 등)을 붙이지 않는다. 특정 제품 루틴을 의료인이 권하는
--    모양이 되면 화장품 표시·광고 규정과 부딪힐 수 있다(2026-12-19 IR 심사 지적, '피부과 간호사' 삭제).
-- 제품 이름은 상점(store_items)에 있는 이름과 **정확히 같아야** 상점 링크·이벤트 할인이 붙는다
-- (src/lib/share/repo.ts: 비슷한 이름으로 넘겨짚지 않는다). 없는 이름은 링크 없이 이름만 보인다.
--
-- 다시 돌려도 된다: 전부 INSERT IGNORE(고정 키).
-- 시각은 UTC 로 적는다(접속 풀이 UTC 기준). 한국 시각 자정 = 전날 15:00 UTC.
-- 적용: mysql -h <host> -u <user> -p <database> < db/seeds/004_discover_demo.sql
-- 전제: 014_routine_shares, 015_rewards_discover 적용

SET NAMES utf8mb4;

INSERT IGNORE INTO users (id) VALUES
  ('c7ea7000-0000-4000-8000-000000000001'),
  ('c7ea7000-0000-4000-8000-000000000002'),
  ('c7ea7000-0000-4000-8000-000000000003'),
  ('c7ea7000-0000-4000-8000-000000000004');

INSERT IGNORE INTO routine_shares
  (code, user_id, routine_id, creator_name, name, time_slot, summary, steps, copies, featured, created_at)
VALUES
  ('HAR1NAM7', 'c7ea7000-0000-4000-8000-000000000001', NULL, '하린', '속광 수분 아침 루틴', 'am',
   '건조한 아침, 4분 수분 레이어링',
   '[{"routineName":"세안","estimatedTime":60,"usingProduct":["1025 독도 클렌저"],"howToUse":["미온수로 얼굴을 적셔요","거품을 내 30초 문지르고 헹궈요"],"tips":["아침엔 거품 세안을 짧게"],"warning":[]},
     {"routineName":"토너","estimatedTime":40,"usingProduct":["다이브인 저분자 히알루론산 토너"],"howToUse":["손바닥에 덜어 얼굴을 감싸듯 눌러 줘요"],"tips":["두 번 겹쳐 바르면 더 촉촉해요"],"warning":[]},
     {"routineName":"세럼","estimatedTime":40,"usingProduct":["다이브인 저분자 히알루론산 세럼"],"howToUse":["2~3방울을 얼굴 전체에 펴 발라요"],"tips":[],"warning":[]},
     {"routineName":"수분크림","estimatedTime":40,"usingProduct":["아쿠아 스쿠알란 수분크림"],"howToUse":["콩알만큼 덜어 얇게 펴요"],"tips":[],"warning":[]},
     {"routineName":"선케어","estimatedTime":30,"usingProduct":["제주알로에 쿨링 선 스프레이 [SPF50+/PA++++]"],"howToUse":["얼굴에서 20cm 떨어져 고르게 뿌려요"],"tips":[],"warning":["눈 주위에는 직접 뿌리지 마세요"]}]',
   0, 1, '2026-12-01 09:00:00'),

  ('S0DAMPM7', 'c7ea7000-0000-4000-8000-000000000002', NULL, '소담', '트러블 진정 저녁 루틴', 'pm',
   '붉은기 올라온 날, 자극 줄이기',
   '[{"routineName":"세안","estimatedTime":60,"usingProduct":["카밍 클리어 아크네 폼 클렌저"],"howToUse":["거품을 충분히 내요","피부를 세게 문지르지 않아요"],"tips":[],"warning":[]},
     {"routineName":"토너패드","estimatedTime":40,"usingProduct":["시카카밍 토너패드"],"howToUse":["결 방향으로 가볍게 닦아요"],"tips":[],"warning":["세게 문지르지 마세요"]},
     {"routineName":"세럼","estimatedTime":40,"usingProduct":["나이아신아마이드 10% + 징크 1%"],"howToUse":["트러블 부위 위주로 얇게 펴요"],"tips":[],"warning":["처음엔 이틀에 한 번부터 시작해요"]},
     {"routineName":"진정 크림","estimatedTime":40,"usingProduct":["레드 블레미쉬 클리어 수딩 크림"],"howToUse":["얇게 두 번 나눠 발라요"],"tips":[],"warning":[]}]',
   0, 1, '2026-12-02 21:00:00'),

  ('YSE7PM23', 'c7ea7000-0000-4000-8000-000000000003', NULL, '윤슬', '촬영 전날 장벽 루틴', 'pm',
   '예민한 날, 장벽부터 채우기',
   '[{"routineName":"세안","estimatedTime":60,"usingProduct":["1025 독도 클렌저"],"howToUse":["미온수로 짧게 씻어요"],"tips":[],"warning":[]},
     {"routineName":"토너","estimatedTime":40,"usingProduct":["세라마이드 모찌 토너"],"howToUse":["화장솜 없이 손으로 두드려요"],"tips":[],"warning":[]},
     {"routineName":"에센스","estimatedTime":40,"usingProduct":["순디 병풀 에센스"],"howToUse":["얼굴 가운데부터 바깥으로 펴요"],"tips":[],"warning":[]},
     {"routineName":"장벽 크림","estimatedTime":60,"usingProduct":["아토베리어365 크림"],"howToUse":["얼굴 전체에 얇게 펴요"],"tips":["건조한 부위엔 한 번 더"],"warning":[]}]',
   0, 1, '2026-12-03 22:00:00'),

  ('EVT1W1NT', 'c7ea7000-0000-4000-8000-000000000001', NULL, '하린', '겨울 장벽 회복 루틴', 'pm',
   '7일 동안 매일 밤, 장벽 회복',
   '[{"routineName":"세안","estimatedTime":60,"usingProduct":["1025 독도 클렌저"],"howToUse":["미온수로 30초 거품 세안"],"tips":[],"warning":[]},
     {"routineName":"토너","estimatedTime":40,"usingProduct":["라운드랩 1025 독도 토너"],"howToUse":["손바닥으로 두 번 눌러 흡수시켜요"],"tips":[],"warning":[]},
     {"routineName":"앰플","estimatedTime":40,"usingProduct":["리얼 히알루로닉 블루 100 앰플"],"howToUse":["2방울을 얼굴 전체에 펴요"],"tips":[],"warning":[]},
     {"routineName":"수딩 크림","estimatedTime":60,"usingProduct":["리얼 히알루로닉 수딩 크림"],"howToUse":["넉넉히 덜어 얇게 두 번"],"tips":["자기 전 마지막 단계예요"],"warning":[]}]',
   0, 1, '2026-12-01 10:00:00'),

  ('EVT2SN3A', 'c7ea7000-0000-4000-8000-000000000003', NULL, '윤슬', '3분 출근 선케어 루틴', 'am',
   '바쁜 아침, 선케어까지 3분',
   '[{"routineName":"물 세안","estimatedTime":30,"usingProduct":[],"howToUse":["미온수로 가볍게 헹궈요"],"tips":[],"warning":[]},
     {"routineName":"토너패드","estimatedTime":40,"usingProduct":["시카카밍 토너패드"],"howToUse":["한 장으로 얼굴 전체를 닦아요"],"tips":[],"warning":[]},
     {"routineName":"수분크림","estimatedTime":40,"usingProduct":["1025 독도 크림"],"howToUse":["얇게 펴 발라요"],"tips":[],"warning":[]},
     {"routineName":"선케어","estimatedTime":30,"usingProduct":["제주알로에 쿨링 선 스프레이 [SPF50+/PA++++]"],"howToUse":["얼굴에서 20cm 떨어져 고르게 뿌려요"],"tips":["외출 2시간마다 덧뿌리기"],"warning":["눈 주위에는 직접 뿌리지 마세요"]}]',
   0, 1, '2026-12-10 08:00:00'),

  ('ED1T0RAM', 'c7ea7000-0000-4000-8000-000000000004', NULL, '유틴 에디터', '톤업 아침 루틴', 'am',
   '칙칙한 날, 나이아신아마이드로 정돈',
   '[{"routineName":"세안","estimatedTime":60,"usingProduct":["딥클렌징폼"],"howToUse":["거품을 내 30초 세안해요"],"tips":[],"warning":[]},
     {"routineName":"토너","estimatedTime":40,"usingProduct":["아쿠아 오아시스 토너"],"howToUse":["손으로 가볍게 두드려요"],"tips":[],"warning":[]},
     {"routineName":"세럼","estimatedTime":40,"usingProduct":["나이아신아마이드 10% + 징크 1%"],"howToUse":["2방울을 얼굴 전체에"],"tips":[],"warning":["처음엔 이틀에 한 번부터 시작해요"]},
     {"routineName":"로션","estimatedTime":40,"usingProduct":["1025 독도 로션"],"howToUse":["얇게 펴 발라요"],"tips":[],"warning":[]},
     {"routineName":"선케어","estimatedTime":30,"usingProduct":["제주알로에 쿨링 선 스프레이 [SPF50+/PA++++]"],"howToUse":["얼굴에서 20cm 떨어져 뿌려요"],"tips":[],"warning":[]}]',
   0, 0, '2026-12-05 08:30:00'),

  ('ED1T0RPM', 'c7ea7000-0000-4000-8000-000000000004', NULL, '유틴 에디터', '주 2회 각질 케어 저녁', 'pm',
   '각질 고민, 산 토너는 주 2회만',
   '[{"routineName":"세안","estimatedTime":60,"usingProduct":["딥클렌징폼"],"howToUse":["거품을 내 30초 세안해요"],"tips":[],"warning":[]},
     {"routineName":"각질 토너","estimatedTime":40,"usingProduct":["글리코릭 애시드 7% 엑스폴리에이팅 토너"],"howToUse":["화장솜에 적셔 한 번만 닦아요"],"tips":[],"warning":["주 2회까지만 써요","레티놀과 같은 날 쓰지 마세요","다음 날 아침 선케어를 꼭 해요"]},
     {"routineName":"에센스","estimatedTime":40,"usingProduct":["콩 에센스"],"howToUse":["손바닥으로 눌러 흡수시켜요"],"tips":[],"warning":[]},
     {"routineName":"크림","estimatedTime":40,"usingProduct":["콩 크림"],"howToUse":["얇게 펴 발라요"],"tips":[],"warning":[]}]',
   0, 0, '2026-12-05 21:30:00');

INSERT IGNORE INTO share_features
  (code, section, creator_role, concern, headline, partner, discount_pct, point_multiplier, starts_at, ends_at, sort)
VALUES
  ('EVT1W1NT', 'event',   '뷰티 크리에이터', '건조', '겨울 장벽 회복 7일 챌린지', '시연 파트너 H&B', 20, 2, '2026-11-30 15:00:00', '2027-01-31 14:59:59', 1),
  ('EVT2SN3A', 'event',   '모델',           NULL,   '3분 출근 선케어',          '시연 파트너 H&B', 15, 3, '2026-12-09 15:00:00', '2027-01-15 14:59:59', 2),
  ('HAR1NAM7', 'creator', '뷰티 크리에이터', '건조', NULL, NULL, NULL, 1, NULL, NULL, 1),
  ('S0DAMPM7', 'creator', '스킨케어 크리에이터', '트러블', NULL, NULL, NULL, 1, NULL, NULL, 2),
  ('YSE7PM23', 'creator', '모델',           '민감', NULL, NULL, NULL, 1, NULL, NULL, 3),
  ('ED1T0RAM', 'concern', '유틴 큐레이션',   '미백', NULL, NULL, NULL, 1, NULL, NULL, 1),
  ('ED1T0RPM', 'concern', '유틴 큐레이션',   '각질', NULL, NULL, NULL, 1, NULL, NULL, 2);
