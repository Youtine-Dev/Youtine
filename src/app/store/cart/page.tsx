import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";

import styles from "../store.module.css";
import { CartView } from "./components/CartView";

export const metadata: Metadata = {
  title: "장바구니",
};

export default function CartPage() {
  return (
    <>
      <PageHeader title="장바구니" />
      <main
        id="main"
        className={`${styles.main} ${styles.narrow}`}
        tabIndex={-1}
      >
        <CartView />
      </main>
    </>
  );
}
