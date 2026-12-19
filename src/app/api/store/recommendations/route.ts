/**
 * GET /api/store/recommendations: '내 고민 성분'이 든 상점 상품(사용자별).
 * 설계·결정: docs/plans/2026-12-02-store-recommend: AI 없음, 고른 고민 8종만, 상점 화면엔 성분 이름만.
 *
 * 응답: `{ hasConcerns, items }`: `items` 는 상점 카드 칸 + `matched`(든 성분, 라벨 표기)·`cautions`(피부 타입 주의 성분).
 * 고민을 하나도 안 골랐으면 `hasConcerns: false`: 화면이 '내 고민에서 고르기' 안내를 그린다.
 *
 * 이미지는 `/api/store/items` 와 같이 **고른 상품만 따로** 읽는다(장당 수십 KB: 전부 읽으면 응답이 MB 단위).
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, selectRows } from "@/lib/db/pool";
import { strArray } from "@/lib/db/rows";
import { shrinkLargeImages } from "@/lib/images";
import { queryCatalog } from "@/lib/store/catalog";
import { type EffectRow, rankForConcerns } from "@/lib/store/recommend";
import { toCatalogEntry } from "@/lib/store/rows";
import { isSkinConcern, isSkinType } from "@/types/skincare";

export const runtime = "nodejs";

const ITEMS_SQL = `
  SELECT s.product_id AS id, p.name, p.brand, p.category, p.created_at, p.ingredients,
         s.price, s.list_price, s.capacity,
         (SELECT COUNT(*) FROM shelf_items x WHERE x.product_id = s.product_id) AS shelf_count
    FROM store_items s
    JOIN products p ON p.id = s.product_id
   WHERE s.active = 1
`;

function toEffect(row: unknown): EffectRow | null {
  if (typeof row !== "object" || row === null) return null;
  const r: Record<string, unknown> = { ...row };
  const kind = r.scenario_kind;
  const relation = r.relation;
  if (
    (kind !== "concern" && kind !== "skin_type") ||
    (relation !== "helps" && relation !== "caution") ||
    typeof r.scenario !== "string" ||
    typeof r.ingredient !== "string"
  )
    return null;
  return {
    scenarioKind: kind,
    scenario: r.scenario,
    ingredient: r.ingredient,
    relation,
  };
}

export async function GET() {
  try {
    const userId = await currentUserId();
    const [profileRows, shelfRows, itemRows, effectRows] = await Promise.all([
      selectRows(
        "SELECT skin_type, concerns FROM skin_profiles WHERE user_id = ?",
        [userId],
      ),
      selectRows("SELECT product_id FROM shelf_items WHERE user_id = ?", [
        userId,
      ]),
      selectRows(ITEMS_SQL),
      selectRows(
        "SELECT scenario_kind, scenario, ingredient, relation FROM ingredient_effects",
      ),
    ]);

    const profile: Record<string, unknown> =
      typeof profileRows[0] === "object" && profileRows[0] !== null
        ? { ...profileRows[0] }
        : {};
    const concerns = strArray(profile.concerns).filter(isSkinConcern);
    if (concerns.length === 0)
      return Response.json({ hasConcerns: false, items: [] });

    const now = Date.now();
    // 상점 '추천순'으로 먼저 줄 세운다. 점수가 같으면 이 순서를 지킨다.
    const catalog = queryCatalog(
      itemRows
        .map((row) => {
          const entry = toCatalogEntry(row, now);
          const r: Record<string, unknown> =
            typeof row === "object" && row !== null ? { ...row } : {};
          return entry && { ...entry, ingredients: strArray(r.ingredients) };
        })
        .filter((entry) => entry !== null),
      {},
    );
    const shelfIds = new Set(
      shelfRows
        .map((row) =>
          typeof row === "object" && row !== null && "product_id" in row
            ? String(row.product_id)
            : "",
        )
        .filter(Boolean),
    );

    const ranked = rankForConcerns({
      items: catalog,
      effects: effectRows
        .map(toEffect)
        .filter((row): row is EffectRow => row !== null),
      concerns,
      skinType: isSkinType(profile.skin_type) ? profile.skin_type : null,
      shelfIds,
    });
    if (ranked.length === 0)
      return Response.json({ hasConcerns: true, items: [] });

    const imageRows = await selectRows(
      `SELECT id, image FROM products
        WHERE image IS NOT NULL AND id IN (${ranked.map(() => "?").join(",")})`,
      ranked.map((item) => item.productId),
    );
    const images = new Map<string, string>();
    for (const row of imageRows) {
      if (typeof row !== "object" || row === null) continue;
      const { id, image }: Record<string, unknown> = { ...row };
      if (typeof id === "string" && typeof image === "string") {
        images.set(id, image);
      }
    }

    const byId = new Map(catalog.map((entry) => [entry.productId, entry]));
    const items = ranked.flatMap(({ productId, matched, cautions }) => {
      const entry = byId.get(productId);
      if (!entry) return [];
      // 정렬·추천용 칸(담긴 수·성분 전체)은 싣지 않는다. 카드가 쓰는 칸만.
      const {
        shelfCount: _shelfCount,
        createdAt: _createdAt,
        ingredients: _ingredients,
        ...item
      } = entry;
      return [{ ...item, image: images.get(productId), matched, cautions }];
    });
    shrinkLargeImages(
      items.map((item) => ({ id: item.productId, image: item.image })),
    );
    return Response.json({ hasConcerns: true, items });
  } catch (error) {
    return dbErrorResponse("api/store/recommendations GET", error);
  }
}
