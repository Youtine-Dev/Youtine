import { formatWon } from "@/lib/store/cart";
import { discountRate } from "@/lib/store/catalog";

import styles from "./PriceTag.module.css";

/**
 * 가격 — 할인율(블러시) · 판매가(굵게) · 정가(취소선). 할인이 없으면 판매가만.
 * `<del>` 은 스크린리더가 취소선을 읽지 않는 경우가 많아 "정가"·"할인"을 숨은 글자로 붙인다.
 */
export function PriceTag({
  price,
  listPrice,
  size = "md",
}: {
  price: number;
  listPrice: number | null;
  size?: "md" | "lg";
}) {
  const rate = discountRate(price, listPrice);

  return (
    <span className={`${styles.tag} ${size === "lg" ? styles.lg : ""}`}>
      {rate !== null && (
        <span className={styles.rate}>
          {rate}%<span className={styles.srOnly}> 할인</span>
        </span>
      )}
      <strong className={styles.price}>{formatWon(price)}</strong>
      {rate !== null && listPrice !== null && (
        <del className={styles.list}>
          <span className={styles.srOnly}>정가 </span>
          {formatWon(listPrice)}
        </del>
      )}
    </span>
  );
}
