/**
 * 선반 제품의 용량·개봉일 직접 고치기 — `PATCH { productId, capacityMl?, openedAt? }`.
 *
 * 안 보낸 칸은 그대로 두고, `null` 은 "모름"으로 되돌린다(용량 → 카테고리 기본값,
 * 개봉일 → 담은 날). 값이 이상하면 조용히 자르지 않고 400 이다.
 */

import { CAPACITY_LIMIT_ML } from "@/lib/capacity";
import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, execute, type SqlParam } from "@/lib/db/pool";
import { intInRange, isoDate, readJsonObject, text } from "@/lib/db/input";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const body = await readJsonObject(request);
  if (!body) {
    return Response.json(
      { message: "JSON 객체 본문이 아닙니다." },
      { status: 400 },
    );
  }

  const productId = text(body.productId, 36);
  if (!productId) {
    return Response.json(
      { message: "productId 가 필요합니다." },
      { status: 400 },
    );
  }

  const sets: string[] = [];
  const params: SqlParam[] = [];

  if (body.capacityMl !== undefined) {
    const capacityMl =
      body.capacityMl === null
        ? null
        : intInRange(body.capacityMl, 1, CAPACITY_LIMIT_ML);
    if (body.capacityMl !== null && capacityMl === null) {
      return Response.json(
        { message: `용량은 1~${CAPACITY_LIMIT_ML} 사이 숫자여야 합니다.` },
        { status: 400 },
      );
    }
    sets.push("capacity_ml = ?");
    params.push(capacityMl);
  }

  if (body.openedAt !== undefined) {
    // isoDate 가 2020년 이전·내일 이후를 막는다 — 미래 개봉일이면 사용 기록이 전부 빠진다.
    const openedAt = body.openedAt === null ? null : isoDate(body.openedAt);
    if (body.openedAt !== null && openedAt === null) {
      return Response.json(
        { message: "개봉일이 올바르지 않습니다." },
        { status: 400 },
      );
    }
    sets.push("opened_at = ?");
    params.push(openedAt);
  }

  if (sets.length === 0) {
    return Response.json(
      { message: "capacityMl 또는 openedAt 이 필요합니다." },
      { status: 400 },
    );
  }

  try {
    // 풀이 FOUND_ROWS 로 붙어 같은 값으로 덮어도 1 — 0 은 "내 선반에 없음"뿐이다.
    const changed = await execute(
      `UPDATE shelf_items SET ${sets.join(", ")} WHERE user_id = ? AND product_id = ?`,
      [...params, await currentUserId(), productId],
    );
    if (changed === 0) {
      return Response.json(
        { message: "내 선반에 없는 제품이에요." },
        { status: 404 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    return dbErrorResponse("api/shelf/item PATCH", error);
  }
}
