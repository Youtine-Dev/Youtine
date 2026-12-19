/**
 * 서비스워커 `/sw.js` — 웹 푸시 수신(push) + 알림 누르기(notificationclick)만 한다.
 *
 * `public/` 이 없는 구조라 Route Handler 로 서빙한다. 루트 경로에서 내려야 스코프가 `/` 전체가 된다
 * (`Service-Worker-Allowed` 는 명시용). 오프라인 캐시(fetch 핸들러)는 두지 않는다 — 요청 범위 밖이고,
 * 잘못 캐시하면 배포 후에도 옛 화면이 남는다.
 *
 * 헤더는 Next PWA 가이드(`node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`)의
 * `/sw.js` 권장값 그대로 — 캐시 없음(새 배포가 바로 반영) + 같은 오리진 스크립트만.
 */

import icon192 from "@/components/brand/icon-192.png";

/*
 * ⚠️ 이 문자열은 브라우저의 서비스워커 전역(self)에서 그대로 돈다 — 번들·트랜스파일을 거치지 않는다.
 *    ES2017 정도의 문법만 쓴다. link 는 같은 오리진 경로만 연다(알림 데이터로 외부 주소를 열지 않게).
 */
const SCRIPT = `
const ICON = ${JSON.stringify(icon192.src)};

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "유틴", {
      body: data.body || "",
      icon: ICON,
      badge: ICON,
      // 같은 알림을 앱이 폴링으로도 띄우면 tag 가 같아 하나로 합쳐진다.
      tag: data.tag || undefined,
      data: { link: data.link || "/" },
    }),
  );
});

function sameOriginUrl(link) {
  try {
    const url = new URL(link, self.location.origin);
    return url.origin === self.location.origin ? url.href : self.location.origin + "/";
  } catch (error) {
    return self.location.origin + "/";
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = sameOriginUrl((event.notification.data || {}).link || "/");
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const exact = windows.find((client) => client.url === target);
      if (exact) return exact.focus();
      // 앱 창이 이미 열려 있으면 새 창을 늘리지 않고 그 창을 옮긴다.
      const open = windows[0];
      if (open) {
        try {
          await open.focus();
          return await open.navigate(target);
        } catch (error) {
          // 서비스워커가 아직 제어하지 않는 창은 navigate 가 실패한다 — 새 창으로.
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
`;

export function GET() {
  return new Response(SCRIPT, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'",
    },
  });
}
