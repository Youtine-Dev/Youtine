/**
 * GET /api/store/items/<productId> — 상품 상세(성분·주의사항·이미지 포함).
 *
 * `productId` 는 `products.id` 다 — 선반의 재구매 딥링크(`/store/<선반 제품 id>`)가 그대로 부른다.
 * 진열에 없거나 내려간 상품은 404 — 화면이 "지금은 팔지 않는 상품"을 알린다.
 */

import { dbErrorResponse, selectRows } from "@/lib/db/pool";
import { shrinkLargeImages } from "@/lib/images";
import { toStoreItemDetail } from "@/lib/store/rows";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/store/items/[productId]">,
) {
  const { productId } = await ctx.params;
  // UUID 는 36자 — 넘치는 값은 어차피 없는 상품이다.
  if (!productId || productId.length > 36) {
    return Response.json(
      { message: "상품 id 가 올바르지 않습니다." },
      { status: 400 },
    );
  }

  try {
    const rows = await selectRows(
      `SELECT s.product_id AS id, p.name, p.brand, p.category, p.created_at,
              p.ingredients, p.warnings, p.image,
              s.price, s.list_price, s.capacity
         FROM store_items s
         JOIN products p ON p.id = s.product_id
        WHERE s.product_id = ? AND s.active = 1`,
      [productId],
    );
    const item = toStoreItemDetail(rows[0], Date.now());
    if (!item) {
      return Response.json(
        { message: "지금은 판매하지 않는 상품이에요." },
        { status: 404 },
      );
    }

    shrinkLargeImages([{ id: item.productId, image: item.image }]);
    return Response.json(item);
  } catch (error) {
    return dbErrorResponse("api/store/items/[productId] GET", error);
  }
}
