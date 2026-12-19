/**
 * 개발 전용 — 지금 바로 테스트 알림 1건(알림함 + 웹 푸시). 루틴 기록 없이 전달 경로만 확인한다.
 * 프로덕션 빌드에선 없는 경로처럼 404.
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, ensureUser } from "@/lib/db/pool";
import { isProduction } from "@/lib/env";
import { deliver } from "@/lib/notify/deliver";

export const runtime = "nodejs";

export async function POST() {
  if (isProduction) return new Response(null, { status: 404 });

  try {
    const userId = await currentUserId();
    await ensureUser(userId);
    await deliver(userId, {
      kind: "info",
      title: "테스트 알림이에요",
      body: "알림이 잘 도착했어요. 이제 루틴 시간을 놓치지 않아요!",
      link: "/",
      // 누를 때마다 새 알림 — 테스트는 같은 키로 막히면 안 된다.
      dedupeKey: `test:${Date.now()}`,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return dbErrorResponse("api/notifications/test POST", error);
  }
}
