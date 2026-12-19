/**
 * GET /api/store/items — 상점 진열 목록.
 *
 *   ?q=        이름·브랜드·카테고리 검색(토큰마다 AND — `/api/products/popular` 와 같은 규칙)
 *   ?brand=    제조사(브랜드) 정확히 일치
 *   ?category= 상점 묶음 키(`STORE_CATEGORY_LABELS`)
 *   ?sort=     popular(기본)·new·priceAsc·priceDesc·discount
 *   ?ids=a,b   고른 상품만(장바구니) — 이때 위 필터는 무시한다. 판매 중이 아닌 id 는 빠진다.
 *
 * 두 번에 나눠 읽는다: 먼저 **이미지 없이** 판매 중인 전부를 읽어 필터·정렬하고(가벼운 칸뿐),
 * 보여 줄 상품의 이미지만 따로 읽는다. 이미지는 장당 수십 KB 라 전부 읽으면 응답 하나가 MB 단위다.
 * 묶기·정렬을 JS 에 두면 카테고리 규칙이 시드와 같은 정규식 한 벌로 끝난다(`src/lib/store/catalog.ts`).
 *
 * ⛔ `shelf_items.thumbnail`(개인 사진)은 고르지 않는다. 공유 이미지는 `products.image` 뿐이다.
 */

import { dbErrorResponse, selectRows } from "@/lib/db/pool";
import { shrinkLargeImages } from "@/lib/images";
import { MAX_LINES } from "@/lib/store/cart";
import {
  isStoreCategoryKey,
  isStoreSort,
  queryCatalog,
  type CatalogQuery,
} from "@/lib/store/catalog";
import { toCatalogEntry } from "@/lib/store/rows";

export const runtime = "nodejs";

/**
 * 한 번에 그리는 상품 수.
 * ponytail: 페이지 없이 상한만 둔다 — 진열이 수백 개를 넘어 상한에 자주 걸리면 커서 페이지를 붙인다.
 */
const LIMIT = 60;
/** `/api/products/popular` 와 같은 검색어 상한 */
const MAX_QUERY_LENGTH = 100;
/** products.brand VARCHAR(120) */
const MAX_BRAND_LENGTH = 120;

const BASE_SQL = `
  SELECT s.product_id AS id, p.name, p.brand, p.category, p.created_at,
         s.price, s.list_price, s.capacity,
         (SELECT COUNT(*) FROM shelf_items x WHERE x.product_id = s.product_id) AS shelf_count
    FROM store_items s
    JOIN products p ON p.id = s.product_id
   WHERE s.active = 1
`;

function bad(message: string): Response {
  return Response.json({ message }, { status: 400 });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const idsParam = params.get("ids");
  const ids = idsParam === null ? null : idsParam.split(",").filter(Boolean);
  if (
    ids &&
    (ids.length === 0 ||
      ids.length > MAX_LINES ||
      ids.some((id) => id.length > 36))
  ) {
    return bad(`ids 는 1~${MAX_LINES}개의 상품 id 여야 합니다.`);
  }

  const q = (params.get("q") ?? "").trim();
  if (q.length > MAX_QUERY_LENGTH) {
    return bad(`검색어는 ${MAX_QUERY_LENGTH}자 이하여야 합니다.`);
  }
  const brand = (params.get("brand") ?? "").trim();
  if (brand.length > MAX_BRAND_LENGTH) {
    return bad(`brand 는 ${MAX_BRAND_LENGTH}자 이하여야 합니다.`);
  }
  // 모르는 값을 "전체"로 바꾸면 필터가 걸린 줄 아는 화면에 전부가 나온다 — 거부한다.
  const category = params.get("category") ?? "";
  if (category && !isStoreCategoryKey(category)) {
    return bad("category 가 올바르지 않습니다.");
  }
  const sort = params.get("sort") ?? "";
  if (sort && !isStoreSort(sort)) {
    return bad("sort 가 올바르지 않습니다.");
  }

  try {
    const rows = ids
      ? await selectRows(
          `${BASE_SQL} AND s.product_id IN (${ids.map(() => "?").join(",")})`,
          ids,
        )
      : await selectRows(BASE_SQL);

    const now = Date.now();
    const catalog = rows
      .map((row) => toCatalogEntry(row, now))
      .filter((entry) => entry !== null);

    const query: CatalogQuery = {
      q,
      brand,
      category: category && isStoreCategoryKey(category) ? category : undefined,
      sort: sort && isStoreSort(sort) ? sort : undefined,
    };
    const picked = (ids ? catalog : queryCatalog(catalog, query)).slice(
      0,
      LIMIT,
    );
    if (picked.length === 0) return Response.json([]);

    const imageRows = await selectRows(
      `SELECT id, image FROM products
        WHERE image IS NOT NULL AND id IN (${picked.map(() => "?").join(",")})`,
      picked.map((item) => item.productId),
    );
    const images = new Map<string, string>();
    for (const row of imageRows) {
      if (typeof row !== "object" || row === null) continue;
      const { id, image }: Record<string, unknown> = { ...row };
      if (typeof id === "string" && typeof image === "string") {
        images.set(id, image);
      }
    }

    // 정렬용 칸은 응답에 싣지 않는다 — 담긴 수는 다른 사용자 행동에서 나온 값이라 화면에 쓸 일이 없다.
    const items = picked.map(
      ({ shelfCount: _shelfCount, createdAt: _createdAt, ...item }) => ({
        ...item,
        image: images.get(item.productId),
      }),
    );
    shrinkLargeImages(
      items.map((item) => ({ id: item.productId, image: item.image })),
    );
    return Response.json(items);
  } catch (error) {
    return dbErrorResponse("api/store/items GET", error);
  }
}
