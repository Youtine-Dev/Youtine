/**
 * 새 병으로 바꾸기(재구매 후) — `POST { productId, capacityMl? }`.
 *
 * 개봉일을 지금으로 바꿔 남은 양을 가득으로 되돌린다. 옛 수행 기록은 개봉일 이전이 되어
 * 사용량에서 자연히 빠진다 — 기록은 지우지 않는다(달성률의 근거다). 상점이 결제 뒤에 부른다.
 */

import { CAPACITY_LIMIT_ML } from "@/lib/capacity";
import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, execute } from "@/lib/db/pool";
import { intInRange, readJsonObject, text } from "@/lib/db/input";

export const runtime = "nodejs";

export async function POST(request: Request) {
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

  // 안 보내면 지금 용량 그대로(COALESCE). 보냈는데 이상하면 400.
  const hasCapacity = body.capacityMl !== undefined && body.capacityMl !== null;
  const capacityMl = hasCapacity
    ? intInRange(body.capacityMl, 1, CAPACITY_LIMIT_ML)
    : null;
  if (hasCapacity && capacityMl === null) {
    return Response.json(
      { message: `용량은 1~${CAPACITY_LIMIT_ML} 사이 숫자여야 합니다.` },
      { status: 400 },
    );
  }

  try {
    /*
     * 시각은 JS 에서 만든다 — 풀이 timezone "Z" 라 UTC 로 들어가고, 읽을 때도 같은 기준이다.
     * DB 의 NOW() 는 서버 time_zone 설정을 따라 어긋날 수 있다.
     */
    const changed = await execute(
      `UPDATE shelf_items
          SET opened_at = ?, capacity_ml = COALESCE(?, capacity_ml)
        WHERE user_id = ? AND product_id = ?`,
      [new Date(), capacityMl, await currentUserId(), productId],
    );
    if (changed === 0) {
      return Response.json(
        { message: "내 선반에 없는 제품이에요." },
        { status: 404 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    return dbErrorResponse("api/shelf/refill POST", error);
  }
}
