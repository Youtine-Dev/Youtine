/**
 * 브라우저 쪽 알림 배선 — 서비스워커 등록, 웹 푸시 구독/해지, 앱이 열려 있을 때 시스템 알림.
 * 클라이언트 컴포넌트에서만 부른다(window·navigator).
 */

import icon192 from "@/components/brand/icon-192.png";

import {
  deletePushSubscription,
  fetchPushPublicKey,
  savePushSubscription,
  type NotificationItem,
} from "@/api/notifications";

/**
 * 웹 푸시를 받을 수 있는 브라우저인가. iOS 는 **홈 화면에 추가한 앱(16.4+)** 에서만
 * `PushManager` 가 생긴다 — Safari 탭에서는 false 라 화면이 설치 안내를 띄운다.
 */
export function pushSupported(): boolean {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** `/sw.js` 를 루트 스코프로 등록. 이미 있으면 같은 등록을 돌려준다(여러 번 불러도 안전). */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  return (
    navigator.serviceWorker
      // updateViaCache none — 배포 후 바뀐 sw.js 를 HTTP 캐시 때문에 놓치지 않게.
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => null)
  );
}

/** VAPID 공개키(base64url) → applicationServerKey 바이트. */
function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameBytes(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  const view = new Uint8Array(a);
  return view.every((byte, i) => byte === b[i]);
}

export type EnablePushResult = "subscribed" | "denied" | "unavailable";

/**
 * 권한 요청 → 구독 → 서버 저장. **반드시 버튼 클릭 안에서** 부른다 —
 * Safari 는 사용자 행동 없이 `requestPermission` 을 부르면 거절하고, 크롬은 그런 사이트를 조용히 차단한다.
 * 그래서 첫 await 가 `requestPermission` 이다(앞에 다른 await 가 끼면 사용자 행동 판정이 풀린다).
 */
export async function enablePush(): Promise<EnablePushResult> {
  if (!pushSupported()) return "unavailable";
  if ((await Notification.requestPermission()) !== "granted") return "denied";

  const { publicKey } = await fetchPushPublicKey();
  // 서버에 VAPID 키가 없다 — 푸시는 못 받지만 알림함·앱 내 알림은 된다.
  if (!publicKey) return "unavailable";

  await registerServiceWorker();
  const registration = await navigator.serviceWorker.ready;
  const key = base64UrlToBytes(publicKey);

  let subscription = await registration.pushManager.getSubscription();
  // 서버 키가 바뀌었으면 옛 구독으로는 못 받는다(403) — 버리고 새로 구독한다.
  if (
    subscription &&
    !sameBytes(subscription.options.applicationServerKey, key)
  ) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    // 크롬은 보이는 알림 없는 푸시를 허용하지 않는다 — true 가 유일한 선택지다.
    userVisibleOnly: true,
    applicationServerKey: key,
  });

  await savePushSubscription(subscription.toJSON());
  return "subscribed";
}

/** 이 기기의 구독만 해지(다른 기기는 그대로). */
export async function disablePush(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await deletePushSubscription({ endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

/**
 * 앱이 열려 있는 동안 폴링으로 받은 새 알림을 시스템 알림으로도 띄운다(결정 Q4 ②).
 * 푸시도 같은 알림을 띄웠다면 tag 가 같아 OS 가 하나로 합친다.
 * `new Notification()` 은 안드로이드 크롬에서 막혀 있어(TypeError) 서비스워커 등록으로 띄운다.
 */
export async function showSystemNotifications(
  items: readonly NotificationItem[],
): Promise<void> {
  if (!("Notification" in window) || Notification.permission !== "granted")
    return;
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return;
  for (const item of items) {
    await registration.showNotification(item.title, {
      body: item.body,
      tag: item.tag,
      icon: icon192.src,
      data: { link: item.link ?? "/" },
    });
  }
}
