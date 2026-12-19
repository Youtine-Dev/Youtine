import { describe, expect, it } from "vitest";

import { isPushEndpoint } from "./endpoint";

describe("isPushEndpoint", () => {
  it("브라우저 푸시 서비스만 받는다", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(
      true,
    );
    expect(
      isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x"),
    ).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/QK")).toBe(true);
    expect(
      isPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=x"),
    ).toBe(true);
  });

  it("내부망·흉내 호스트·http·포트·계정은 막는다(SSRF)", () => {
    expect(isPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(
      false,
    );
    expect(isPushEndpoint("https://127.0.0.1/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(
      false,
    );
    expect(isPushEndpoint("https://evilpush.apple.com.example/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isPushEndpoint("https://a@fcm.googleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://fcm%2egoogleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/a%2Fb")).toBe(
      true,
    );
    expect(isPushEndpoint("not a url")).toBe(false);
  });
});
