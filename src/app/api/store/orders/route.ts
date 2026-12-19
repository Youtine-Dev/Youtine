/**
 * 상점 주문(모의 결제, 결정 Q1) — `orders` + `order_items`.
 *
 *   GET  /api/store/orders — 내 주문, 최신순
 *   POST /api/store/orders — 본문 `{ items: [{ productId, qty }] }` → 결제 완료 주문 1건
 *
 * ⛔ **결제 금액은 여기서 DB 가격으로 다시 계산한다.** 본문의 가격·합계는 읽지 않는다
 *    (`narrowOrderLines`·`priceOrder` — `src/lib/store/order.ts`).
 */

import { currentUserId } from "@/lib/auth/anonUser";
import {
  dbErrorResponse,
  ensureUser,
  selectRows,
  withTransaction,
} from "@/lib/db/pool";
import { readJsonObject } from "@/lib/db/input";
import { shrinkLargeImages } from "@/lib/images";
import { eventProductsFor, featureFor } from "@/lib/discover/repo";
import { balanceOf } from "@/lib/points/repo";
import { checkSpend, eventSpendable } from "@/lib/points/rules";
import { eventKey } from "@/lib/store/cart";
import { narrowOrderLines, priceOrder } from "@/lib/store/order";
import { findShare } from "@/lib/share/repo";
import { toSellableRow, toStoreOrders } from "@/lib/store/rows";

export const runtime = "nodejs";

/**
 * 내역에 보여 줄 최근 주문 수.
 * ponytail: 페이지 없이 상한만 — 시연 앱이라 20건이면 충분하다. 넘치면 커서 페이지를 붙인다.
 */
const ORDER_LIMIT = 20;

/** 주문 id 들의 품목 + 지금 카탈로그의 이미지·카테고리('선반에 담기'가 카테고리를 쓴다). */
async function selectOrderItems(orderIds: readonly string[]) {
  if (orderIds.length === 0) return [];
  return selectRows(
    `SELECT oi.order_id, oi.product_id, oi.qty, oi.unit_price, oi.name, oi.brand,
            p.image, p.category
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
      WHERE oi.order_id IN (${orderIds.map(() => "?").join(",")})
      ORDER BY oi.name`,
    [...orderIds],
  );
}

function shrinkOrderImages(orders: ReturnType<typeof toStoreOrders>): void {
  shrinkLargeImages(
    orders.flatMap((order) =>
      order.items.map((item) => ({ id: item.productId, image: item.image })),
    ),
  );
}

export async function GET() {
  try {
    const orderRows = await selectRows(
      `SELECT id, total, points_used, created_at FROM orders
        WHERE user_id = ?
        ORDER BY created_at DESC, id
        LIMIT ${ORDER_LIMIT}`,
      [await currentUserId()],
    );
    const ids = orderRows.flatMap((row) =>
      typeof row === "object" &&
      row !== null &&
      "id" in row &&
      typeof row.id === "string"
        ? [row.id]
        : [],
    );
    const orders = toStoreOrders(orderRows, await selectOrderItems(ids));
    shrinkOrderImages(orders);
    /*
     * 같은 상품 이미지는 응답에 한 번만 싣는다 — 줄마다 data URL 을 실으면 같은 상품을 20번 산
     * 내역이 같은 그림을 20번 보냈다(최대 수 MB, 검토 확정). 화면이 상품 id 로 다시 잇는다.
     */
    const seen = new Set<string>();
    for (const order of orders) {
      for (const item of order.items) {
        if (!item.image) continue;
        if (seen.has(item.productId)) delete item.image;
        else seen.add(item.productId);
      }
    }
    return Response.json(orders);
  } catch (error) {
    return dbErrorResponse("api/store/orders GET", error);
  }
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) {
    return Response.json(
      { message: "JSON 객체 본문이 아닙니다." },
      { status: 400 },
    );
  }
  const lines = narrowOrderLines(body);
  if (typeof lines === "string") {
    return Response.json({ message: lines }, { status: 400 });
  }

  try {
    const userId = await currentUserId();
    const orderId = crypto.randomUUID();

    /*
     * 이벤트 가격표(015). 줄에 붙은 이벤트마다 지금 열려 있는지, 그 상품이 이벤트 플레이리스트의
     * 상품인지 서버가 다시 확인한다(클라이언트가 보낸 할인을 믿지 않는다). 쓰기가 아니라 트랜잭션 밖에서 읽는다.
     */
    const eventPrices = new Map<string, number>();
    for (const code of new Set(lines.flatMap((line) => line.event ?? []))) {
      const feature = await featureFor(code);
      const share = feature?.event ? await findShare(code) : null;
      if (!feature?.event || !share) continue;
      for (const product of await eventProductsFor(
        share.steps,
        feature.event.discountPct,
      )) {
        eventPrices.set(eventKey(code, product.productId), product.eventPrice);
      }
    }

    const result = await withTransaction(async (conn) => {
      await ensureUser(userId, conn);

      // 판매 중인 것만 — 내려간 상품을 "그때 가격"으로 사는 길을 열지 않는다.
      const [found] = await conn.execute(
        `SELECT s.product_id, s.price, p.name, p.brand
           FROM store_items s
           JOIN products p ON p.id = s.product_id
          WHERE s.active = 1
            AND s.product_id IN (${lines.map(() => "?").join(",")})`,
        lines.map((line) => line.productId),
      );
      const sellable = (Array.isArray(found) ? found : [])
        .map(toSellableRow)
        .filter((row) => row !== null);

      const priced = priceOrder(lines, sellable, eventPrices);
      // 하나라도 못 사면 주문 전체를 거절한다. 일부만 결제하면 고른 것과 다른 주문이 된다.
      if ("missing" in priced || "ended" in priced) return priced;

      /*
       * 포인트 사용(015). 사용자 행을 잠가 같은 사람의 동시 결제가 같은 잔액을 두 번 쓰지 못하게 한다.
       * 차감 행과 주문이 같은 트랜잭션이라 한쪽만 남지 않는다.
       */
      await conn.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
        userId,
      ]);
      // 포인트는 이벤트가로 산 줄에만 쓴다(할인 원가를 그 브랜드 이벤트 예산이 진다, rules.ts 머리 주석).
      const spend = checkSpend(
        body.points,
        await balanceOf(userId, conn),
        eventSpendable(priced.items),
      );
      if (typeof spend === "string") return { pointsError: spend };

      await conn.execute(
        `INSERT INTO orders (id, user_id, status, total, points_used) VALUES (?, ?, 'paid', ?, ?)`,
        [orderId, userId, priced.total, spend],
      );
      for (const item of priced.items) {
        await conn.execute(
          `INSERT INTO order_items (order_id, product_id, qty, unit_price, name, brand, event_code)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            item.productId,
            item.qty,
            item.price,
            item.name,
            item.brand,
            item.event ?? null,
          ],
        );
      }
      if (spend > 0) {
        await conn.execute(
          `INSERT INTO point_ledger (id, user_id, delta, reason, ref, memo)
           VALUES (?, ?, ?, 'purchase', ?, '상품 결제')`,
          [crypto.randomUUID(), userId, -spend, orderId],
        );
      }
      return priced;
    });

    if ("pointsError" in result) {
      return Response.json({ message: result.pointsError }, { status: 400 });
    }
    if ("ended" in result) {
      return Response.json(
        {
          message:
            "이벤트가 끝난 상품이 있어요. 장바구니에서 가격을 확인하고 다시 결제해 주세요.",
          ended: result.ended,
        },
        { status: 409 },
      );
    }

    if ("missing" in result) {
      return Response.json(
        {
          message:
            "지금은 판매하지 않는 상품이 있어요. 장바구니에서 빼고 다시 결제해 주세요.",
          missing: result.missing,
        },
        { status: 400 },
      );
    }

    // 응답은 GET 과 같은 모양 — 커밋된 행을 다시 읽어 만든다(created_at 은 DB 시계).
    const orders = toStoreOrders(
      await selectRows(
        `SELECT id, total, points_used, created_at FROM orders WHERE id = ?`,
        [orderId],
      ),
      await selectOrderItems([orderId]),
    );
    const order = orders[0];
    if (!order) throw new Error("커밋한 주문을 다시 읽지 못했습니다.");
    shrinkOrderImages(orders);
    return Response.json(order, { status: 201 });
  } catch (error) {
    return dbErrorResponse("api/store/orders POST", error);
  }
}
