import Link from "next/link";

import type { StoreItem } from "@/api/store";

import { ItemImage } from "./ItemImage";
import { PriceTag } from "./PriceTag";
import styles from "./StoreItemCard.module.css";

/**
 * 진열 그리드의 상품 한 칸. 카드 전체가 상세(`/store/<id>`)로 가는 링크 하나다.
 * `note`·`warn` 은 '내 고민 성분' 칸만 쓴다. 든 성분("○○ 포함")과 피부 타입 주의 성분.
 */
export function StoreItemCard({
  item,
  note,
  warn,
}: {
  item: StoreItem;
  note?: string;
  warn?: string;
}) {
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
          {note && <span className={styles.note}>{note}</span>}
          {warn && <span className={styles.warn}>{warn}</span>}
        </span>
      </Link>
    </li>
  );
}
