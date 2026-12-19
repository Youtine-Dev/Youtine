/**
 * GET /api/discover: 둘러보기 큐레이션(이벤트 플레이리스트 · 크리에이터 루틴 · 에디터 추천).
 * 공개 데이터라 사용자 구분이 필요 없다. 이벤트 가격은 서버가 계산한다(결제 때 다시 계산).
 */

import { dbErrorResponse } from "@/lib/db/pool";
import { discoverFeed } from "@/lib/discover/repo";

export const runtime = "nodejs";

export async function GET() {
  try {
    return Response.json(await discoverFeed());
  } catch (error) {
    return dbErrorResponse("api/discover GET", error);
  }
}
