/**
 * 알림 1건 전달 — 알림함 INSERT + 그 사용자 기기들로 웹 푸시. **서버 전용**.
 *
 * 스케줄러·테스트 API 가 같이 쓴다. 암호화(ECDH·HKDF·AES-GCM)는 `web-push` 에 맡긴다(결정 Q4).
 */

import { sendNotification, WebPushError } from "web-push";

import { execute, selectRows } from "@/lib/db/pool";
import { serverEnv } from "@/lib/env";

import type { Notice } from "./routine";

let warnedNoVapid = false;

/** 사용자 1명당 푸시를 받는 기기 수. ponytail: 6대 이상 쓰는 사용자가 생기면 오래된 기기부터 빠진다. */
export const MAX_DEVICES = 5;

/**
 * 알림함에 넣고, **처음 들어갔을 때만** 푸시한다. 넣었으면 true.
 *
 * UNIQUE(user_id, dedupe_key) + INSERT IGNORE 라 1분마다 같은 판정을 반복해도, 서버가 여러 대여도
 * 영향 행 1 을 받는 쪽은 하나뿐이다 — 그쪽만 푸시하므로 중복 발송이 없다.
 */
export async function deliver(
  userId: string,
  notice: Notice,
): Promise<boolean> {
  const inserted = await execute(
    `INSERT IGNORE INTO notifications (user_id, kind, title, body, link, dedupe_key)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      userId,
      notice.kind,
      notice.title,
      notice.body,
      notice.link,
      notice.dedupeKey,
    ],
  );
  if (inserted === 0) return false;

  await pushToUser(userId, notice);
  return true;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function pushToUser(userId: string, notice: Notice): Promise<void> {
  const vapid = serverEnv.vapid;
  if (!vapid) {
    if (!warnedNoVapid) {
      warnedNoVapid = true;
      console.warn(
        "[notify] VAPID 키가 없어 웹 푸시를 건너뜁니다(알림함은 동작).",
      );
    }
    return;
  }

  // 알림 1건이 보내는 푸시 수를 묶는다. 구독을 수천 개 넣어 발송 한 번으로 서버를 붙잡지 못하게.
  // 구독 API 도 같은 상한으로 오래된 기기를 지운다.
  const rows = await selectRows(
    `SELECT id, endpoint, p256dh, auth FROM push_subscriptions
     WHERE user_id = ? ORDER BY id DESC LIMIT ${MAX_DEVICES}`,
    [userId],
  );
  // 서비스워커가 읽는 모양. tag = dedupe 키 — 앱이 열려 있어 폴링으로도 띄우면 같은 tag 라 하나로 합쳐진다.
  const payload = JSON.stringify({
    title: notice.title,
    body: notice.body,
    link: notice.link,
    tag: notice.dedupeKey,
  });

  await Promise.all(
    rows.map(async (row) => {
      if (typeof row !== "object" || row === null || !("id" in row)) return;
      const id = Number(row.id);
      const subscription = {
        endpoint: str("endpoint" in row ? row.endpoint : null),
        keys: {
          p256dh: str("p256dh" in row ? row.p256dh : null),
          auth: str("auth" in row ? row.auth : null),
        },
      };
      try {
        await sendNotification(subscription, payload, {
          vapidDetails: vapid,
          // 루틴 알림은 평소 시각이 지나면 의미가 없다 — 기기가 오래 꺼져 있었으면 버리게 한다.
          TTL: notice.kind === "routine" ? 30 * 60 : 24 * 60 * 60,
          // 응답 없이 멈춘 연결이 스케줄러 주기를 붙잡지 않게 끊는다(끊기면 아래 catch 로 간다).
          timeout: 10_000,
        });
        await execute(
          "UPDATE push_subscriptions SET last_ok_at = CURRENT_TIMESTAMP WHERE id = ?",
          [id],
        );
      } catch (error) {
        // 410 Gone·404 = 구독 만료·해지. 계속 보내면 매번 실패만 쌓인다.
        if (
          error instanceof WebPushError &&
          (error.statusCode === 404 || error.statusCode === 410)
        ) {
          await execute("DELETE FROM push_subscriptions WHERE id = ?", [id]);
          return;
        }
        // ⛔ endpoint 는 로그에 남기지 않는다 — 그 URL 자체가 그 기기로 보내는 권한이다.
        console.warn(
          "[notify] 푸시 실패:",
          error instanceof WebPushError ? error.statusCode : error,
        );
      }
    }),
  );
}
