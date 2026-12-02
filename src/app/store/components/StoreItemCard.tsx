import Link from "next/link";

import type { StoreItem } from "@/api/store";

import { ItemImage } from "./ItemImage";
import { PriceTag } from "./PriceTag";
import styles from "./StoreItemCard.module.css";

/** 진열 그리드의 상품 한 칸. 카드 전체가 상세(`/store/<id>`)로 가는 링크 하나다. */
export function StoreItemCard({ item }: { item: StoreItem }) {
  return (
    <li className={styles.cell}>
      <Link href={`/store/${item.productId}`} className={styles.card}>
        <ItemImage
          image={item.image}
          category={item.category}
          categoryKey={item.categoryKey}
          badge={item.isNew ? "NEW" : undefined}
        />
        <span className={styles.body}>
          <span className={styles.brand}>{item.brand || "브랜드 미상"}</span>
          <span className={styles.name}>{item.name}</span>
          <span className={styles.price}>
            <PriceTag price={item.price} listPrice={item.listPrice} />
          </span>
        </span>
      </Link>
    </li>
  );
}
