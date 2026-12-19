import type { Metadata } from "next";

import { TopAppBar } from "@/components/TopAppBar/TopAppBar";

import { DiscoverFeed } from "./components/DiscoverFeed";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "둘러보기",
};

/**
 * 둘러보기(2026-12-19 새 탭, 계획서 D2·D4): 이벤트 플레이리스트, 크리에이터 루틴, 고민별 찾기, 공유 코드.
 * 다른 사람의 루틴을 담는 곳이라 유입의 입구이고, 이벤트 제품을 할인가로 사는 길이다.
 */
export default function DiscoverPage() {
  return (
    <>
      <TopAppBar title="둘러보기" />
      <main id="main" className={styles.main}>
        <DiscoverFeed />
      </main>
    </>
  );
}
