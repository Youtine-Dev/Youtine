/** 웹 푸시 구독 해지 — 알림을 끄면 이 기기의 구독만 지운다(다른 기기는 그대로). */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, execute } from "@/lib/db/pool";
import { readJsonObject, text } from "@/lib/db/input";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  const endpoint = text(body?.endpoint, 500);
  if (!endpoint) {
    return Response.json(
      { message: "endpoint 가 필요합니다." },
      { status: 400 },
    );
  }

  try {
    // user_id 조건 — 남의 endpoint 를 알아도 남의 구독은 못 지운다.
    await execute(
      "DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?",
      [endpoint, await currentUserId()],
    );
    return Response.json({ ok: true });
  } catch (error) {
    return dbErrorResponse("api/push/unsubscribe POST", error);
  }
}
