/** 알림 읽음 처리 — 알림함을 열면 그때 받은 목록의 최신 id 까지 읽은 것으로 한다. */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, execute } from "@/lib/db/pool";
import { intInRange, readJsonObject } from "@/lib/db/input";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  // id 상한 없이 "전부 읽음"으로 하면 목록을 받은 뒤 새로 온 알림도 못 보고 읽음이 된다.
  const upToId = intInRange(body?.upToId, 1, Number.MAX_SAFE_INTEGER);
  if (upToId === null) {
    return Response.json(
      { message: "upToId(양의 정수)가 필요합니다." },
      { status: 400 },
    );
  }

  try {
    const updated = await execute(
      `UPDATE notifications SET read_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND read_at IS NULL AND id <= ?`,
      [await currentUserId(), upToId],
    );
    return Response.json({ updated });
  } catch (error) {
    return dbErrorResponse("api/notifications/read POST", error);
  }
}
