"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

import { Icon } from "@/components/Icon";
import { NAV_TABS, isActiveTab } from "@/components/nav/tabs";

import styles from "./PageHeader.module.css";

/**
 * 하위 화면의 내비게이션 바(iOS): 왼쪽 뒤로, 가운데 제목, 오른쪽 화면 전용 버튼.
 * 맨 위에서는 바 배경이 없고, 내용이 바 밑으로 들어가면 유리 막대가 된다(scroll edge effect).
 * 뒤로가기가 필요해 클라이언트 컴포넌트다.
 */
export function PageHeader({
  title,
  actions,
}: {
  title: string;
  /** 오른쪽 버튼(예: 장바구니). 44px 아이콘 버튼으로 맞출 것. */
  actions?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  /*
   * 알림·공유 링크·북마크로 바로 열린 창은 방문 기록이 이 화면 한 칸뿐이라 back() 이 아무 일도
   * 하지 않는다. 그때는 이 화면이 속한 탭의 첫 화면으로 올라간다(/scan·/concern → 화장대,
   * /store/… → 상점, 속한 탭이 없으면 홈). replace 라 올라간 뒤 뒤로가기가 이 화면으로 돌아오지 않는다.
   */
  const goBack = () => {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.replace(
      NAV_TABS.find((tab) => isActiveTab(pathname, tab))?.href ?? "/",
    );
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={styles.bar} data-scrolled={scrolled ? "" : undefined}>
      <div className={styles.inner}>
        <button
          className={styles.back}
          type="button"
          onClick={goBack}
          aria-label="뒤로 가기"
        >
          <Icon name="chevron_left" className={styles.backIcon} />
        </button>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.actions}>{actions}</div>
      </div>
    </header>
  );
}
