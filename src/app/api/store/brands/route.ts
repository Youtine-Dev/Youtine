/**
 * GET /api/store/brands — 진열 중인 상품의 제조사(= 브랜드)와 상품 수. 많은 순.
 * 브랜드 미상(빈 문자열)은 칩으로 고를 수 없으니 뺀다.
 */

import { dbErrorResponse, selectRows } from "@/lib/db/pool";

export const runtime = "nodejs";

export async function GET() {
  try {
    const rows = await selectRows(
      `SELECT p.brand, COUNT(*) AS count
         FROM store_items s
         JOIN products p ON p.id = s.product_id
        WHERE s.active = 1 AND p.brand <> ''
        GROUP BY p.brand
        ORDER BY count DESC, p.brand`,
    );

    const brands = rows.flatMap((row) => {
      if (typeof row !== "object" || row === null) return [];
      const { brand, count }: Record<string, unknown> = { ...row };
      // COUNT 는 BIGINT 라 드라이버 설정에 따라 문자열로 올 수 있다.
      const n = Number(count);
      return typeof brand === "string" && Number.isFinite(n)
        ? [{ brand, count: n }]
        : [];
    });
    return Response.json(brands);
  } catch (error) {
    return dbErrorResponse("api/store/brands GET", error);
  }
}
