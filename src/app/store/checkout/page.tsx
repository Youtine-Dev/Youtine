import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";
import { clampQty } from "@/lib/store/cart";

import styles from "../store.module.css";
import { CheckoutView } from "./components/CheckoutView";

export const metadata: Metadata = {
  title: "결제",
};

/**
 * 결제(모의, 결정 Q1). 기본은 장바구니 전체, `?item=<id>&qty=<n>` 이면 상세의 '바로 구매' 한 품목.
 * 배송지는 묻지 않는다 — 배송이 없는 시연이다.
 */
export default async function CheckoutPage({
  searchParams,
}: PageProps<"/store/checkout">) {
  const { item, qty } = await searchParams;
  const direct =
    typeof item === "string" && item && item.length <= 36
      ? { productId: item, qty: clampQty(Number(qty)) }
      : null;

  return (
    <>
      <PageHeader title="결제" />
      <main
        id="main"
        className={`${styles.main} ${styles.narrow}`}
        tabIndex={-1}
      >
        <CheckoutView direct={direct} />
      </main>
    </>
  );
}
