/**
 * 내 선반 제품별 남은 양(추정) — 용량·개봉일·사용 횟수·남은 일수·재구매 권유.
 * 계산은 `src/lib/refill.ts`. 011 마이그레이션이 없는 DB 에서는 503 이다(선반 목록은 영향 없음).
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse } from "@/lib/db/pool";
import { shelfUsage } from "@/lib/refill";

export const runtime = "nodejs";

export async function GET() {
  try {
    return Response.json(await shelfUsage(await currentUserId()));
  } catch (error) {
    return dbErrorResponse("api/shelf/usage GET", error);
  }
}
