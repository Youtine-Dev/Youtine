import { formatWon } from "@/lib/store/cart";

import styles from "./OrderSummary.module.css";

/** 금액 요약 — 장바구니·결제가 같은 표를 쓴다(`cartSummary` 결과). */
export function OrderSummary({
  listTotal,
  saved,
  total,
}: {
  listTotal: number;
  saved: number;
  total: number;
}) {
  return (
    <dl className={styles.summary}>
      <div className={styles.row}>
        <dt>상품 금액</dt>
        <dd>{formatWon(listTotal)}</dd>
      </div>
      {saved > 0 && (
        <div className={`${styles.row} ${styles.saved}`}>
          <dt>할인</dt>
          <dd>−{formatWon(saved)}</dd>
        </div>
      )}
      <div className={`${styles.row} ${styles.total}`}>
        <dt>결제 금액</dt>
        <dd>{formatWon(total)}</dd>
      </div>
    </dl>
  );
}
