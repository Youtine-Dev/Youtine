/**
 * GET /api/points: 내 포인트 잔액·연속 일수·내역. 처음 부르는 사람에게는 환영 포인트를 한 번 준다.
 * 적립은 루틴 수행 저장(`/api/runs` POST)이, 사용은 주문(`/api/store/orders` POST)이 한다.
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse } from "@/lib/db/pool";
import { ensureWelcome, pointSummary } from "@/lib/points/repo";

export const runtime = "nodejs";

export async function GET() {
  try {
    const userId = await currentUserId();
    await ensureWelcome(userId);
    return Response.json(await pointSummary(userId));
  } catch (error) {
    return dbErrorResponse("api/points GET", error);
  }
}
