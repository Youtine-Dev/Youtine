import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";

import styles from "../store.module.css";
import { ItemDetail } from "./components/ItemDetail";

export const metadata: Metadata = {
  title: "상품 정보",
};

/**
 * 상품 상세. `productId` 는 `products.id` 라 선반의 **재구매 딥링크**(`/store/<선반 제품 id>`)로도 온다.
 */
export default async function StoreItemPage({
  params,
}: PageProps<"/store/[productId]">) {
  const { productId } = await params;

  return (
    <>
      <PageHeader title="상품 정보" />
      <main id="main" className={styles.main} tabIndex={-1}>
        <ItemDetail productId={productId} />
      </main>
    </>
  );
}
