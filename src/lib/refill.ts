/**
 * 선반 남은 양 계산(DB 읽기) — **서버 전용**. Route Handler 와 알림 스케줄러(P3)가 쓴다.
 *
 * ⛔ 클라이언트에서 import 하지 말 것(`@/lib/db/pool` 이 접속 정보를 읽는다). 순수 계산은
 *    `src/lib/capacity.ts` 에 있고 그쪽은 어디서나 쓸 수 있다.
 *
 * 사용 횟수의 근거: `routine_runs.completed_step_ids`(완료한 단계 id 배열) → `routine_steps.using_product`
 * (제품 **이름** 배열 — id 가 아니다) → 선반 제품 이름과 정규화 매칭(`matchShelfProduct`).
 */

import type { ShelfUsage } from "@/api/shelf";
import {
  defaultCapacityMl,
  estimateDaysLeft,
  estimateRemaining,
  needsRefill,
  perUseMl,
  tallyUses,
} from "@/lib/capacity";
import { selectRows } from "@/lib/db/pool";

const DAY_MS = 86_400_000;

/** opened_at 이 NULL 이면 담은 시각으로 본다(011 마이그레이션). */
const SHELF_SQL = `
  SELECT s.product_id, p.name, p.brand, p.category, s.capacity_ml,
         COALESCE(s.opened_at, s.created_at) AS opened_at,
         si.product_id IS NOT NULL AS in_store
    FROM shelf_items s
    JOIN products p ON p.id = s.product_id
    -- 상점에서 파는가 — 재구매 링크·알림은 팔 때만(진열 31개 vs 선반 수천 개라 대부분은 안 판다)
    LEFT JOIN store_items si ON si.product_id = s.product_id AND si.active = 1
   WHERE s.user_id = ?
   ORDER BY s.created_at
`;

/*
 * 수행 1건 × 완료 단계 1개 = 1행. JSON_TABLE 로 id 배열을 펼쳐 단계와 잇는다(MariaDB 10.6+).
 * routines.user_id 를 한 번 더 거는 이유: 단계 id 는 클라이언트가 보낸 문자열이라 남의 단계 id 가
 * 섞여 와도 내 루틴의 단계만 센다.
 *
 * ponytail: 루틴을 다시 만들면 단계 id 가 새로 발급돼(api/routines PUT) 옛 수행의 단계가 사라진다 —
 * 그 수행분은 사용량에서 빠진다(남은 양이 실제보다 많게 보인다). 단계 스냅샷을 수행 기록에
 * 남기게 되면 그걸로 바꾼다.
 */
const STEP_RUNS_SQL = `
  SELECT r.started_at, st.using_product
    FROM routine_runs r
    JOIN JSON_TABLE(r.completed_step_ids, '$[*]'
           COLUMNS (step_id VARCHAR(64) PATH '$')) AS j
    JOIN routine_steps st ON st.id = j.step_id
    JOIN routines ro ON ro.id = st.routine_id AND ro.user_id = r.user_id
   WHERE r.user_id = ? AND r.started_at >= ?
`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** MariaDB 의 JSON 은 LONGTEXT 별칭이라 문자열로 올 수도, 파싱돼 올 수도 있다(rows.ts 와 같은 이유). */
function strArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }
  if (typeof value !== "string") return [];
  try {
    return strArray(JSON.parse(value));
  } catch {
    return [];
  }
}

type Loaded = { productName: string; brand: string; usage: ShelfUsage };

async function loadUsage(userId: string, now: Date): Promise<Loaded[]> {
  const items = (await selectRows(SHELF_SQL, [userId])).flatMap((row) => {
    if (!isRecord(row) || !(row.opened_at instanceof Date)) return [];
    const id = str(row.product_id);
    if (!id) return [];
    const capacity =
      typeof row.capacity_ml === "number" && row.capacity_ml > 0
        ? row.capacity_ml
        : null;
    return [
      {
        id,
        name: str(row.name),
        brand: str(row.brand),
        category: str(row.category),
        capacity,
        openedAt: row.opened_at,
        // MariaDB 는 비교식을 0/1 숫자로 준다
        inStore: Number(row.in_store) === 1,
      },
    ];
  });
  if (items.length === 0) return [];

  // 가장 이른 개봉일 이전 수행은 어느 제품에도 안 세므로 DB 에서부터 거른다.
  const since = new Date(
    Math.min(...items.map((item) => item.openedAt.getTime())),
  );
  const steps = (await selectRows(STEP_RUNS_SQL, [userId, since])).flatMap(
    (row) =>
      isRecord(row) && row.started_at instanceof Date
        ? [
            {
              startedAt: row.started_at,
              usingProduct: strArray(row.using_product),
            },
          ]
        : [],
  );

  const tally = tallyUses({
    items,
    steps,
    recentSince: new Date(now.getTime() - 14 * DAY_MS),
  });

  return items.map((item) => {
    const { uses, recentUses } = tally.get(item.id) ?? {
      uses: 0,
      recentUses: 0,
    };
    const capacityMl = item.capacity ?? defaultCapacityMl(item.category);
    const { remainingMl, ratio } = estimateRemaining({
      capacityMl,
      uses,
      category: item.category,
    });
    const daysLeft = estimateDaysLeft({
      remainingMl,
      recentUses,
      perUseMl: perUseMl(item.category),
      openedDaysAgo: (now.getTime() - item.openedAt.getTime()) / DAY_MS,
    });
    return {
      productName: item.name,
      brand: item.brand,
      usage: {
        productId: item.id,
        capacityMl,
        capacityKnown: item.capacity !== null,
        openedAt: item.openedAt.toISOString(),
        uses,
        remainingMl,
        ratio,
        daysLeft,
        needsRefill: needsRefill({ ratio, daysLeft }),
        inStore: item.inStore,
      },
    };
  });
}

/** 내 선반 제품별 남은 양 — `GET /api/shelf/usage`. */
export async function shelfUsage(userId: string): Promise<ShelfUsage[]> {
  return (await loadUsage(userId, new Date())).map((row) => row.usage);
}

/**
 * 재구매를 권할 제품 — 용량 소진 알림(P3)이 부른다. 브랜드 미상은 빈 문자열이다(products 규칙).
 * 도착지는 상점 상세 `/store/{productId}` — 단 상점에서 파는 제품일 때만(`inStore`).
 */
export async function findRefillCandidates(userId: string): Promise<
  {
    productId: string;
    productName: string;
    brand: string;
    ratio: number;
    daysLeft: number | null;
    inStore: boolean;
  }[]
> {
  return (await loadUsage(userId, new Date()))
    .filter((row) => row.usage.needsRefill)
    .map((row) => ({
      productId: row.usage.productId,
      productName: row.productName,
      brand: row.brand,
      ratio: row.usage.ratio,
      daysLeft: row.usage.daysLeft,
      inStore: row.usage.inStore,
    }));
}
