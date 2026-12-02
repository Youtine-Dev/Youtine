/**
 * 푸시 구독 endpoint 허용 목록.
 *
 * 서버가 이 URL 로 POST 를 보내므로 **아무 주소나 받으면 SSRF 통로**가 된다(내부망·임의 호스트로 요청).
 * 실제 브라우저 푸시 서비스만 허용한다 — Chrome·Edge(FCM), Firefox(Mozilla), Safari(Apple), 구 Edge(WNS).
 * ponytail: 새 브라우저 푸시 서비스가 생기면 여기에 호스트를 더한다(그 전엔 그 브라우저만 구독이 400).
 */

const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];
const PUSH_HOST_SUFFIXES = [".push.apple.com", ".notify.windows.com"];

export function isPushEndpoint(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  // 포트·계정 정보가 붙은 주소는 브라우저가 만들지 않는다.
  if (url.protocol !== "https:" || url.port !== "" || url.username !== "") {
    return false;
  }
  const host = url.hostname;
  return (
    PUSH_HOSTS.includes(host) ||
    PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}
