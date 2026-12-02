/**
 * 알림·웹 푸시 API — 서버 `/api/notifications/*`·`/api/push/*` 를 부른다.
 *
 * ponytail: 원래 자리는 `src/api/notifications.ts`(도메인별 API 모듈) — P3 범위 밖이라 여기 두었다.
 *           옮길 때 import 경로만 바뀐다.
 */

import { api } from "./client";

export type NotificationKind = "routine" | "refill" | "info";

export type NotificationItem = {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  /** 앱 안 경로(`/routine`·`/store/…`). 없으면 누를 곳이 없는 안내다. */
  link: string | null;
  /** 시스템 알림 tag — 푸시와 앱 내 표시가 같은 알림을 하나로 합친다. */
  tag: string;
  createdAt: string;
  readAt: string | null;
};

export type NotificationPrefs = { enabled: boolean; tz: string | null };

export type NotificationsResponse = {
  items: NotificationItem[];
  unread: number;
  prefs: NotificationPrefs;
};

export const fetchNotifications = () =>
  api.get<NotificationsResponse>("/notifications");

/** `upToId` 이하만 읽음 처리 — 목록을 받은 뒤 새로 온 알림까지 읽은 것으로 만들지 않는다. */
export const markNotificationsRead = (input: { upToId: number }) =>
  api.post<{ updated: number }>("/notifications/read", input);

export const saveNotificationPrefs = (input: {
  enabled: boolean;
  tz: string;
}) => api.put<NotificationPrefs>("/notifications/prefs", input);

/** 개발 전용 — 지금 바로 테스트 알림 1건(알림함 + 푸시). 프로덕션은 404. */
export const sendTestNotification = () =>
  api.post<{ ok: true }>("/notifications/test");

export const fetchPushPublicKey = () =>
  api.get<{ publicKey: string | null }>("/push/public-key");

/** `PushSubscription.toJSON()` 모양 그대로 보낸다. */
export const savePushSubscription = (input: PushSubscriptionJSON) =>
  api.post<{ ok: true }>("/push/subscribe", input);

export const deletePushSubscription = (input: { endpoint: string }) =>
  api.post<{ ok: true }>("/push/unsubscribe", input);
