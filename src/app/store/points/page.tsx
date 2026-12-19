import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";

import { PointsView } from "./components/PointsView";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "포인트",
};

/** 포인트 잔액·모으는 법·내역(015). 1P = 1원, 이벤트 제품 결제에 쓴다. */
export default function PointsPage() {
  return (
    <>
      <PageHeader title="포인트" />
      <main id="main" className={styles.main}>
        <PointsView />
      </main>
    </>
  );
}
