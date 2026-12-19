"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon } from "@/components/Icon";
import { YoutineIcon } from "@/components/YoutineIcon";

import { NAV_TABS, isActiveTab, isImmersive, tabAriaCurrent } from "./tabs";
import styles from "./SideNav.module.css";

/**
 * lg(1024px) 이상의 사이드바. 탭바와 같은 배열(NAV_TABS)을 쓴다(sidebars.md: 넓은 화면은 사이드바).
 * 표시/숨김은 CSS 로만 전환한다. JS 로 뷰포트를 분기하면 SSR/하이드레이션이 어긋난다.
 */
export function SideNav() {
  const pathname = usePathname();

  // 루틴 수행 화면은 데스크톱에서도 몰입 화면이다(BottomNav 와 같은 규칙).
  if (isImmersive(pathname)) return null;

  return (
    <nav className={styles.nav} aria-label="주요 메뉴">
      <span className={styles.brand}>
        <YoutineIcon size={28} className={styles.brandIcon} />
        <span className={styles.brandName}>유틴</span>
      </span>

      <ul className={styles.list}>
        {NAV_TABS.map((tab) => {
          const active = isActiveTab(pathname, tab);

          return (
            <li key={tab.label}>
              <Link
                href={tab.href}
                className={`${styles.item} ${active ? styles.active : ""}`}
                aria-current={tabAriaCurrent(pathname, tab)}
              >
                <Icon name={tab.icon} filled={active} className={styles.icon} />
                <span className={styles.label}>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
