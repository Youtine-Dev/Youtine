/**
 * 상점 DB 행 → 응답 타입 좁히기 — **서버 전용**(Route Handler 만 쓴다).
 *
 * 제품 공통 칸(이름·브랜드·카테고리·성분·이미지·created_at)은 `toProduct` 를 그대로 쓴다 —
 * 같은 `products` 행을 두 벌로 좁히면 JSON 컬럼 처리 같은 함정을 한쪽만 고치게 된다.
 * `as` 로 단정하지 않는 규율도 `src/lib/db/rows.ts` 와 같다.
 */

import type { StoreItem, StoreItemDetail, StoreOrder } from "@/api/store";
import { toProduct } from "@/lib/db/rows";

import { isNewItem, storeCategory } from "./catalog";
import type { SellableRow } from "./order";

function record(row: unknown): Record<string, unknown> | null {
  return typeof row === "object" && row !== null && !Array.isArray(row)
    ? { ...row }
    : null;
}

/** INT 는 number 로, COUNT(BIGINT)·DECIMAL 은 드라이버 설정에 따라 문자열로 올 수 있어 둘 다 받는다. */
function num(value: unknown): number | null {
  const n =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function optStr(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** `store_items` × `products` 한 행. 고른 칸: id(=product_id)·name·brand·category·price·list_price·capacity·created_at(+image). */
export function toStoreItem(row: unknown, now: number): StoreItem | null {
  const r = record(row);
  const product = toProduct(row);
  const price = r ? num(r.price) : null;
  if (!r || !product || price === null) return null;

  return {
    productId: product.id,
    name: product.productName,
    brand: product.productCompany ?? "",
    category: product.category,
    categoryKey: storeCategory({
      category: product.category,
      name: product.productName,
    }),
    image: product.image,
    price,
    listPrice: num(r.list_price),
    capacity: optStr(r.capacity),
    isNew: isNewItem(product.createdAt, now),
  };
}

/** 상세 — 목록 칸 + ingredients·warnings. */
export function toStoreItemDetail(
  row: unknown,
  now: number,
): StoreItemDetail | null {
  const item = toStoreItem(row, now);
  const product = toProduct(row);
  if (!item || !product) return null;
  return {
    ...item,
    ingredients: product.ingredients,
    warnings: product.warnings ?? null,
  };
}

/**
 * 목록 필터·정렬(`queryCatalog`)용 — 상품 칸 + 담긴 수(shelf_count)·카탈로그 등록일.
 * 둘은 정렬에만 쓰고 응답에서는 뺀다.
 */
export function toCatalogEntry(
  row: unknown,
  now: number,
): (StoreItem & { shelfCount: number; createdAt: string }) | null {
  const item = toStoreItem(row, now);
  const product = toProduct(row);
  if (!item || !product) return null;
  return {
    ...item,
    shelfCount: num(record(row)?.shelf_count) ?? 0,
    createdAt: product.createdAt,
  };
}

/** 주문 가격 재계산용 — `store_items` × `products` 의 product_id·price·name·brand. */
export function toSellableRow(row: unknown): SellableRow | null {
  const r = record(row);
  const productId = optStr(r?.product_id);
  const price = num(r?.price);
  const name = optStr(r?.name);
  if (!r || !productId || price === null || !name) return null;
  return {
    productId,
    price,
    name,
    brand: typeof r.brand === "string" ? r.brand : "",
  };
}

/**
 * `orders` 행들 + `order_items`(× products LEFT JOIN) 행들 → 주문 목록.
 * 품목 행은 `order_id` 로 묶는다 — 주문마다 쿼리하면 N+1 이다.
 */
export function toStoreOrders(
  orderRows: readonly unknown[],
  itemRows: readonly unknown[],
): StoreOrder[] {
  const itemsByOrder = new Map<string, StoreOrder["items"]>();
  for (const row of itemRows) {
    const r = record(row);
    const orderId = optStr(r?.order_id);
    const productId = optStr(r?.product_id);
    const qty = num(r?.qty);
    const unitPrice = num(r?.unit_price);
    if (!r || !orderId || !productId || qty === null || unitPrice === null)
      continue;

    const list = itemsByOrder.get(orderId) ?? [];
    list.push({
      productId,
      qty,
      unitPrice,
      name: optStr(r.name) ?? "",
      brand: optStr(r.brand) ?? "",
      image: optStr(r.image) ?? undefined,
      category: optStr(r.category),
    });
    itemsByOrder.set(orderId, list);
  }

  return orderRows.flatMap((row) => {
    const r = record(row);
    const id = optStr(r?.id);
    const total = num(r?.total);
    if (!r || !id || total === null) return [];
    const createdAt =
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : (optStr(r.created_at) ?? "");
    return [
      {
        id,
        status: "paid" as const,
        total,
        pointsUsed: num(r.points_used) ?? 0,
        createdAt,
        items: itemsByOrder.get(id) ?? [],
      },
    ];
  });
}
