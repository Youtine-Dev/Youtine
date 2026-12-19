/**
 * 웹 푸시 구독 저장 — 브라우저 `PushSubscription.toJSON()` 을 그대로 받는다.
 *
 * 같은 브라우저가 다시 구독하면 endpoint 가 같다 → UNIQUE 로 덮어쓴다(기기당 1행).
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, ensureUser, execute } from "@/lib/db/pool";
import { readJsonObject, text } from "@/lib/db/input";
import { MAX_DEVICES } from "@/lib/notify/deliver";
import { isPushEndpoint } from "@/lib/notify/endpoint";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  const keys =
    typeof body?.keys === "object" && body.keys !== null ? body.keys : null;
  // 길이 상한 = 012 컬럼(endpoint 500 · p256dh 200 · auth 100).
  const endpoint = text(body?.endpoint, 500);
  const p256dh = keys && "p256dh" in keys ? text(keys.p256dh, 200) : null;
  const auth = keys && "auth" in keys ? text(keys.auth, 100) : null;

  if (!endpoint || !p256dh || !auth || !isPushEndpoint(endpoint)) {
    return Response.json(
      { message: "푸시 구독 형식이 올바르지 않습니다." },
      { status: 400 },
    );
  }

  try {
    const userId = await currentUserId();
    await ensureUser(userId);
    await execute(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth)`,
      [userId, endpoint, p256dh, auth],
    );
    // 사용자당 최근 기기 MAX_DEVICES 대만 남긴다(구독을 무한히 쌓아 발송을 부풀리지 못하게).
    await execute(
      `DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN (
         SELECT id FROM (SELECT id FROM push_subscriptions WHERE user_id = ?
                         ORDER BY id DESC LIMIT ${MAX_DEVICES}) AS keep)`,
      [userId, userId],
    );
    return Response.json({ ok: true });
  } catch (error) {
    return dbErrorResponse("api/push/subscribe POST", error);
  }
}
