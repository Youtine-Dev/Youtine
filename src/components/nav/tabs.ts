/**
 * 네비게이션 단일 출처.
 *
 * `BottomNav`(모바일)와 `SideNav`(데스크톱)가 **같은 배열을 공유**한다.
 * 탭 정의가 두 벌이 되면 반드시 어긋난다(한쪽에만 탭을 추가하고 잊는 식으로).
 */

import type { Route } from "next";

export type NavTab = {
  /** Material Symbols(Rounded) 아이콘 이름 */
  icon: string;
  label: string;
  href: Route;
  /** 이 탭에 속하는 하위 화면 경로(탭 루트와 주소가 다른 것). 그 화면에서도 이 탭이 켜진다. */
  also?: readonly string[];
};

/**
 * 2026-12-19 재배치(docs/plans/2026-12-19-apple-ui-ir D2).
 * 탭은 '이동'만 한다(tab-bars.md › Best practices). 제품 등록(스캔)은 행동이라 화장대의 툴바로,
 * 내 고민은 가끔 여는 설정이라 화장대의 하위 화면으로 옮겼다. 주소(/scan, /concern)는 그대로다.
 * 순서는 하루의 흐름이다: 오늘 할 일(홈) → 내 루틴 → 남의 루틴 → 사기 → 내 물건.
 */
export const NAV_TABS: readonly NavTab[] = [
  { icon: "home", label: "홈", href: "/" },
  { icon: "event_repeat", label: "루틴", href: "/routine" },
  { icon: "explore", label: "둘러보기", href: "/discover", also: ["/r"] },
  { icon: "storefront", label: "상점", href: "/store" },
  {
    icon: "shelves",
    label: "화장대",
    href: "/vanity",
    also: ["/scan", "/concern"],
  },
];

function under(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * 탭 활성 판정. 하위 경로(`/routine/new`)에서도 그 탭이 켜져 있어야 "지금 어디인지"가 보인다.
 * `/` 는 모든 경로의 접두사라 정확히 일치할 때만. `/` 를 붙여 비교해야 `/routines` 같은 형제
 * 경로가 `/routine` 탭을 켜지 않는다.
 */
export function isActiveTab(pathname: string, tab: NavTab): boolean {
  if (tab.href === "/") return pathname === "/";
  return (
    under(pathname, tab.href) ||
    (tab.also ?? []).some((base) => under(pathname, base))
  );
}

/**
 * 탭 링크의 aria-current. "page" 는 탭 루트 그 자체일 때만 붙이고, 하위 화면(/store/cart,
 * /scan, /r/코드)에서는 "true"(지금 이 구역)다. "page" 를 붙이면 화면낭독기가 다른 주소로 가는
 * 링크를 '현재 페이지'라고 읽는다.
 */
export function tabAriaCurrent(
  pathname: string,
  tab: NavTab,
): "page" | "true" | undefined {
  if (pathname === tab.href) return "page";
  return isActiveTab(pathname, tab) ? "true" : undefined;
}

/**
 * 루틴 수행 화면(`/routine/<루틴id>/1` …)은 한 가지 일에 집중시키는 화면이라
 * 네비게이션을 감춘다(모달처럼 화면을 덮는 경우만 탭바를 숨길 수 있다, tab-bars.md).
 * 빠져나가는 길은 헤더의 닫기 버튼이다. **모바일·데스크톱 양쪽에 같이 적용한다.**
 */
export const IMMERSIVE_PATH = /^\/routine\/[^/]+\//;

export function isImmersive(pathname: string): boolean {
  return IMMERSIVE_PATH.test(pathname);
}
