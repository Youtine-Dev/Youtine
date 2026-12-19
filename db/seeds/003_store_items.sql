-- db/seeds/003_store_items.sql — 상점 진열 상품 + 시연 가격 (010_store 다음에 실행)
--
-- 무엇을 올리나: 공유 카탈로그(products) 중 **이미지가 있는 제품**(결정 Q2). 이미지 없는 상품 카드는
--   아이콘뿐이라 상점처럼 보이지 않는다. 카탈로그가 다른 운영·QA 양쪽에서 **같은 파일**이 돌도록
--   id 를 박지 않고 SELECT 로 고른다. INSERT IGNORE 라 다시 돌리면 **새로 이미지가 생긴 제품만**
--   추가되고, 이미 올라간 상품의 가격은 바뀌지 않는다.
--
-- 가격: 실제 시세가 아니라 **상점이 정한 시연 가격**이다(Q2 — 화해 가격을 쓰지 않는다).
--   카테고리별 기준가 + CRC32(id) 로 정한 결정적 변동 → 1,000원 단위 + 900 으로 끝난다(예: 15,900).
--   같은 id 면 어느 서버에서 돌려도 같은 값이다. 대략 3개 중 1개는 정가(list_price)를 붙여
--   10~30% 할인으로 보인다. 정가는 500원 단위로 올림해 판매가보다 항상 크다(010 의 CHECK).
--
-- 카테고리: products.category 는 **자유 문자열**(AI 추출·사용자 입력)이라 정규식으로 묶는다.
--   카테고리로 못 정하면 제품명으로, 그래도 못 정하면 기타. 순서가 곧 우선순위다
--   ("선크림"이 크림보다, "클렌징 폼"이 폼 마스크보다 먼저).
--   ⚠️ 이 정규식은 src/lib/store/catalog.ts 의 STORE_CATEGORIES 와 **같은 문자열**이어야 한다 —
--      상점 화면의 카테고리 필터가 그쪽으로 묶는다. catalog.test.ts 가 두 곳이 같은지 확인한다.
--
-- 적용: mysql -h <host> -u <user> -p <database> < db/seeds/003_store_items.sql

SET NAMES utf8mb4;

INSERT IGNORE INTO store_items (product_id, price, list_price)
SELECT priced.id,
       priced.price,
       -- 할인율 10·15·20·25·30% 중 하나. 정가 = (판매가 + 100) / (1 - 할인율), 500원 단위 올림.
       CASE
         WHEN priced.sale_seed % 3 = 0
         THEN CEIL((priced.price + 100) * 100 / (90 - (priced.sale_seed DIV 3 % 5) * 5) / 500) * 500
       END
  FROM (
    SELECT grouped.id,
           tier.base + (CRC32(grouped.id) % tier.span) * 1000 + 900 AS price,
           -- 가격과 다른 씨앗 — 같은 CRC 를 쓰면 비싼 상품만 할인되는 식으로 둘이 엮인다.
           CRC32(CONCAT(grouped.id, ':sale')) AS sale_seed
      FROM (
        SELECT p.id,
               COALESCE(
                 CASE
                   WHEN p.category REGEXP '선(크림|케어|스틱|세럼|젤|로션|블록|쿠션|스크린|밀크|플루이드|스프레이)|자외선|sun|spf' THEN 'sun'
                   WHEN p.category REGEXP '클렌|세안|폼|cleans' THEN 'cleansing'
                   WHEN p.category REGEXP '마스크|팩|mask' THEN 'mask'
                   WHEN p.category REGEXP '세럼|앰플|에센스|부스터|serum|ampoule|essence' THEN 'serum'
                   WHEN p.category REGEXP '크림|로션|에멀|젤|cream|lotion|emulsion|gel' THEN 'cream'
                   WHEN p.category REGEXP '토너|스킨|미스트|패드|toner|mist|pad' THEN 'toner'
                 END,
                 CASE
                   WHEN p.name REGEXP '선(크림|케어|스틱|세럼|젤|로션|블록|쿠션|스크린|밀크|플루이드|스프레이)|자외선|sun|spf' THEN 'sun'
                   WHEN p.name REGEXP '클렌|세안|폼|cleans' THEN 'cleansing'
                   WHEN p.name REGEXP '마스크|팩|mask' THEN 'mask'
                   WHEN p.name REGEXP '세럼|앰플|에센스|부스터|serum|ampoule|essence' THEN 'serum'
                   WHEN p.name REGEXP '크림|로션|에멀|젤|cream|lotion|emulsion|gel' THEN 'cream'
                   WHEN p.name REGEXP '토너|스킨|미스트|패드|toner|mist|pad' THEN 'toner'
                 END,
                 'etc'
               ) AS category_key
          FROM products p
         WHERE p.image IS NOT NULL
           AND p.name <> ''
      ) grouped
      -- 기준가(원) · 변동 폭(1,000원 단위 칸 수). 예: 세럼 18,900 ~ 30,900원.
      JOIN (
                  SELECT 'sun' AS category_key, 15000 AS base, 9 AS span
        UNION ALL SELECT 'cleansing', 9000, 8
        UNION ALL SELECT 'mask', 1000, 4
        UNION ALL SELECT 'serum', 18000, 13
        UNION ALL SELECT 'cream', 16000, 13
        UNION ALL SELECT 'toner', 13000, 9
        UNION ALL SELECT 'etc', 12000, 10
      ) tier ON tier.category_key = grouped.category_key
  ) priced;
