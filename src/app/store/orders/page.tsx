import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";

import styles from "../store.module.css";
import { OrderList } from "./components/OrderList";

export const metadata: Metadata = {
  title: "주문 내역",
};

/**
 * 주문 내역. `?placed=<주문 id>` 면 맨 위에 그 주문의 **완료 카드**를 띄운다 — 결제 직후 도착지다.
 * 완료 화면을 따로 두지 않고 URL 에 실어 두면 새로고침해도 완료 카드가 그대로 남는다.
 */
export default async function OrdersPage({
  searchParams,
}: PageProps<"/store/orders">) {
  const { placed } = await searchParams;

  return (
    <>
      <PageHeader title="주문 내역" />
      <main
        id="main"
        className={`${styles.main} ${styles.narrow}`}
        tabIndex={-1}
      >
        <OrderList placedId={typeof placed === "string" ? placed : null} />
      </main>
    </>
  );
}
