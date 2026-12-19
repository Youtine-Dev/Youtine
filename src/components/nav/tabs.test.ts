import { describe, expect, it } from "vitest";

import { isActiveTab, NAV_TABS, type NavTab, tabAriaCurrent } from "./tabs";

const tab = (href: string): NavTab => {
  const found = NAV_TABS.find((item) => item.href === href);
  if (!found) throw new Error(`탭 없음: ${href}`);
  return found;
};

describe("isActiveTab", () => {
  it("하위 경로에서도 그 탭이 켜진다 (3라운드 I13: /routine/new 에서 활성 표시 0)", () => {
    expect(isActiveTab("/routine/new", tab("/routine"))).toBe(true);
    expect(isActiveTab("/routine", tab("/routine"))).toBe(true);
  });

  it("홈은 정확히 / 일 때만(모든 경로의 접두사라서)", () => {
    expect(isActiveTab("/", tab("/"))).toBe(true);
    expect(isActiveTab("/scan", tab("/"))).toBe(false);
  });

  it("이름이 겹치는 형제 경로는 켜지 않는다", () => {
    expect(isActiveTab("/routines", tab("/routine"))).toBe(false);
  });

  it("제품 등록·내 피부는 화장대 탭의 하위 화면이다 (2026-12-19 재배치)", () => {
    expect(isActiveTab("/scan", tab("/vanity"))).toBe(true);
    expect(isActiveTab("/concern", tab("/vanity"))).toBe(true);
    expect(isActiveTab("/scanner", tab("/vanity"))).toBe(false);
  });

  it("공유 루틴 화면(/r/코드)은 둘러보기 탭이 켜진다", () => {
    expect(isActiveTab("/r/7K3P9QXM", tab("/discover"))).toBe(true);
    expect(isActiveTab("/routine", tab("/discover"))).toBe(false);
  });

  it("탭은 5개 이하, 이름은 한 단어(tab-bars.md › Best practices)", () => {
    expect(NAV_TABS.length).toBeLessThanOrEqual(5);
    for (const item of NAV_TABS) expect(item.label).not.toMatch(/\s/);
  });
});

describe("tabAriaCurrent", () => {
  it("탭 루트에서만 page, 하위 화면에서는 true(다른 주소로 가는 링크를 현재 페이지라 읽지 않게)", () => {
    expect(tabAriaCurrent("/store", tab("/store"))).toBe("page");
    expect(tabAriaCurrent("/store/cart", tab("/store"))).toBe("true");
    expect(tabAriaCurrent("/scan", tab("/vanity"))).toBe("true");
    expect(tabAriaCurrent("/", tab("/"))).toBe("page");
    expect(tabAriaCurrent("/scan", tab("/store"))).toBeUndefined();
  });
});
