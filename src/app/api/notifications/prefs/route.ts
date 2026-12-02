/**
 * 알림 설정 — 켜기/끄기 + 시간대. 스케줄러는 `enabled = 1` 인 사용자만 본다.
 *
 * tz 는 브라우저 `Intl` 이 자동으로 보낸다. 루틴 시각·"오늘"·밤 판정이 전부 이 값 기준이라
 * 서버(UTC) 시계로 대신 판정하지 않는다.
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, ensureUser, execute } from "@/lib/db/pool";
import { readJsonObject, text } from "@/lib/db/input";
import { isValidTimeZone } from "@/lib/notify/routine";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const body = await readJsonObject(request);
  // VARCHAR(64). 진짜 IANA 이름이 아니면 스케줄러의 Intl 이 매 주기 던진다 — 저장 전에 막는다.
  const tz = text(body?.tz, 64);
  if (
    !body ||
    typeof body.enabled !== "boolean" ||
    !tz ||
    !isValidTimeZone(tz)
  ) {
    return Response.json(
      { message: "enabled(boolean)·tz(IANA 시간대)가 필요합니다." },
      { status: 400 },
    );
  }

  try {
    const userId = await currentUserId();
    await ensureUser(userId);
    await execute(
      `INSERT INTO notification_prefs (user_id, enabled, tz) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), tz = VALUES(tz)`,
      [userId, body.enabled ? 1 : 0, tz],
    );
    return Response.json({ enabled: body.enabled, tz });
  } catch (error) {
    return dbErrorResponse("api/notifications/prefs PUT", error);
  }
}
