import type { Metadata } from "next";

import { TopAppBar } from "@/components/TopAppBar/TopAppBar";

import { VanityHub } from "./components/VanityHub";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "화장대",
};

/**
 * 화장대(2026-12-19 새 탭, 계획서 D2): 내 피부 · 내 제품 · 바르는 약 · 선반 리포트 · 포인트·주문.
 * 옛 스캔·내 고민 탭은 이 화면의 하위 화면(/scan, /concern)이 됐다.
 */
export default function VanityPage() {
  return (
    <>
      <TopAppBar title="화장대" />
      <main id="main" className={styles.main}>
        <VanityHub />
      </main>
    </>
  );
}
