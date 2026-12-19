/**
 * 둘러보기 큐레이션과 이벤트 할인 읽기. **서버 전용**(DB 접속). 클라이언트에서 import 하지 말 것.
 * 이벤트 가격은 여기와 주문 라우트가 같은 함수(`eventProductsFor`)로 계산한다.
 */

import type {
  DiscoverFeed,
  DiscoverItem,
  EventProduct,
  PlaylistEvent,
} from "@/api/discover";
import type { SharedStep } from "@/api/shares";
import { selectRows } from "@/lib/db/pool";
import { eventPrice, isEventOpen } from "@/lib/points/rules";
import { narrowSharedSteps } from "@/lib/share/repo";

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? { ...value } : null;

const asDate = (value: unknown): Date | null => {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
};

const optText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

function minutesOf(steps: readonly SharedStep[]): number | null {
  const seconds = steps.reduce((sum, step) => sum + step.estimatedTime, 0);
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;
}

/**
 * 스냅샷 단계의 제품 중 상점에서 파는 것. 이름이 **정확히 같은** 상품만(repo.ts 와 같은 규칙:
 * 비슷한 이름으로 넘겨짚으면 다른 상품을 할인해 준다).
 */
export async function eventProductsFor(
  steps: readonly SharedStep[],
  discountPct: number | null,
): Promise<EventProduct[]> {
  const names = [...new Set(steps.flatMap((step) => step.usingProduct))];
  if (names.length === 0) return [];
  const rows = await selectRows(
    `SELECT s.product_id, s.price, p.name, p.brand FROM store_items s JOIN products p ON p.id = s.product_id
      WHERE s.active = 1 AND p.name IN (${names.map(() => "?").join(",")})`,
    names,
  );
  const products = rows.flatMap((row) => {
    const r = record(row);
    const price = Number(r?.price);
    if (!r || typeof r.product_id !== "string" || !Number.isInteger(price))
      return [];
    return [
      {
        productId: r.product_id,
        name: String(r.name),
        brand: typeof r.brand === "string" ? r.brand : "",
        price,
        eventPrice: discountPct ? eventPrice(price, discountPct) : price,
      },
    ];
  });
  // 루틴 단계 순서대로(사용자가 보는 순서)
  const order = new Map(names.map((name, index) => [name, index]));
  return products.sort(
    (a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99),
  );
}

type FeatureRow = {
  code: string;
  section: "event" | "creator" | "concern";
  creatorRole: string | null;
  concern: string | null;
  headline: string | null;
  partner: string | null;
  discountPct: number | null;
  pointMultiplier: number;
  startsAt: Date | null;
  endsAt: Date | null;
  name: string;
  creatorName: string | null;
  time: "am" | "pm";
  summary: string;
  steps: SharedStep[];
  copies: number;
};

function toFeature(row: unknown): FeatureRow | null {
  const r = record(row);
  const steps = narrowSharedSteps(r?.steps);
  if (
    !r ||
    !steps ||
    typeof r.code !== "string" ||
    typeof r.name !== "string" ||
    (r.section !== "event" &&
      r.section !== "creator" &&
      r.section !== "concern") ||
    (r.time_slot !== "am" && r.time_slot !== "pm")
  )
    return null;
  const discount = Number(r.discount_pct);
  return {
    code: r.code,
    section: r.section,
    creatorRole: optText(r.creator_role),
    concern: optText(r.concern),
    headline: optText(r.headline),
    partner: optText(r.partner),
    discountPct: Number.isInteger(discount) && discount > 0 ? discount : null,
    pointMultiplier: Number(r.point_multiplier) || 1,
    startsAt: asDate(r.starts_at),
    endsAt: asDate(r.ends_at),
    name: r.name,
    creatorName: optText(r.creator_name),
    time: r.time_slot,
    summary: typeof r.summary === "string" ? r.summary : "",
    steps,
    copies: Number(r.copies) || 0,
  };
}

const FEATURE_SQL = `
  SELECT f.code, f.section, f.creator_role, f.concern, f.headline, f.partner, f.discount_pct,
         f.point_multiplier, f.starts_at, f.ends_at,
         s.name, s.creator_name, s.time_slot, s.summary, s.steps, s.copies
    FROM share_features f
    JOIN routine_shares s ON s.code = f.code
   WHERE f.active = 1 AND s.revoked_at IS NULL`;

async function toItem(row: FeatureRow, now: Date): Promise<DiscoverItem> {
  let event: PlaylistEvent | null = null;
  if (row.section === "event" && isEventOpen(row.startsAt, row.endsAt, now)) {
    event = {
      headline: row.headline ?? row.name,
      partner: row.partner,
      discountPct: row.discountPct,
      pointMultiplier: row.pointMultiplier,
      endsAt: row.endsAt ? row.endsAt.toISOString() : null,
      products: await eventProductsFor(row.steps, row.discountPct),
    };
  }
  return {
    code: row.code,
    name: row.name,
    creatorName: row.creatorName,
    creatorRole: row.creatorRole,
    time: row.time,
    summary: row.summary,
    stepCount: row.steps.length,
    minutes: minutesOf(row.steps),
    copies: row.copies,
    concern: row.concern,
    event,
  };
}

/** 둘러보기 화면 전체. 끝난 이벤트는 이벤트 칸에서 빠진다(크리에이터 칸으로 옮기지 않는다). */
export async function discoverFeed(now = new Date()): Promise<DiscoverFeed> {
  const rows = (
    await selectRows(`${FEATURE_SQL} ORDER BY f.sort, f.created_at`)
  )
    .map(toFeature)
    .filter((row): row is FeatureRow => row !== null);
  const items = await Promise.all(
    rows.map(async (row) => ({ row, item: await toItem(row, now) })),
  );
  return {
    events: items
      .filter(({ row, item }) => row.section === "event" && item.event)
      .map(({ item }) => item),
    creators: items
      .filter(({ row }) => row.section === "creator")
      .map(({ item }) => item),
    picks: items
      .filter(({ row }) => row.section === "concern")
      .map(({ item }) => item),
  };
}

/** 공유 하나의 둘러보기 정보(공유 화면이 이벤트 구매 칸을 그릴 때). 없거나 끝났으면 event 가 null. */
export async function featureFor(
  code: string,
  now = new Date(),
): Promise<DiscoverItem | null> {
  const [row] = await selectRows(`${FEATURE_SQL} AND f.code = ?`, [code]);
  const feature = toFeature(row);
  return feature ? toItem(feature, now) : null;
}
