/**
 * 알림함 — 최근 알림 목록 + 안 읽은 수 + 내 알림 설정.
 *
 * 앱이 열려 있으면 1분마다 부른다(폴링) — 응답 하나로 배지·목록·설정 스위치가 다 그려지게 묶었다.
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, selectRows } from "@/lib/db/pool";
import type {
  NotificationItem,
  NotificationsResponse,
} from "@/api/notifications";

export const runtime = "nodejs";

/** 알림함은 최근 것만 본다 — 오래된 루틴 알림은 다시 볼 이유가 없다. */
const LIST_LIMIT = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function iso(value: unknown): string | null {
  return value instanceof Date ? value.toISOString() : null;
}

function toItem(row: unknown): NotificationItem | null {
  if (!isRecord(row)) return null;
  const { id, kind, title, body, link, dedupe_key, created_at, read_at } = row;
  const createdAt = iso(created_at);
  if (
    (kind !== "routine" && kind !== "refill" && kind !== "info") ||
    typeof title !== "string" ||
    typeof body !== "string" ||
    typeof dedupe_key !== "string" ||
    createdAt === null
  ) {
    return null;
  }
  return {
    // BIGINT — 드라이버 설정에 따라 문자열로 올 수 있어 숫자로 맞춘다.
    id: Number(id),
    kind,
    title,
    body,
    link: typeof link === "string" ? link : null,
    tag: dedupe_key,
    createdAt,
    readAt: iso(read_at),
  };
}

export async function GET() {
  try {
    const userId = await currentUserId();
    const [rows, unreadRows, prefRows] = await Promise.all([
      selectRows(
        `SELECT id, kind, title, body, link, dedupe_key, created_at, read_at
           FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ${LIST_LIMIT}`,
        [userId],
      ),
      selectRows(
        "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL",
        [userId],
      ),
      selectRows(
        "SELECT enabled, tz FROM notification_prefs WHERE user_id = ?",
        [userId],
      ),
    ]);

    const unread = isRecord(unreadRows[0]) ? Number(unreadRows[0].n) || 0 : 0;
    const pref = isRecord(prefRows[0]) ? prefRows[0] : null;

    return Response.json({
      items: rows.map(toItem).filter((item) => item !== null),
      unread,
      prefs: {
        enabled: pref !== null && Number(pref.enabled) === 1,
        tz: pref !== null && typeof pref.tz === "string" ? pref.tz : null,
      },
    } satisfies NotificationsResponse);
  } catch (error) {
    return dbErrorResponse("api/notifications GET", error);
  }
}
