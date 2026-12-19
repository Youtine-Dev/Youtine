import { formatWon } from "@/lib/store/cart";

import styles from "./OrderSummary.module.css";

/** 금액 요약 — 장바구니·결제가 같은 표를 쓴다(`cartSummary` 결과). */
export function OrderSummary({
  listTotal,
  saved,
  total,
  points = 0,
}: {
  listTotal: number;
  saved: number;
  total: number;
  /** 결제에 쓸 포인트(1P = 1원). 결제 금액은 이것을 뺀 값 한 줄뿐이다(두 값이 함께 '결제 금액'으로 보였다, 검토 확정). */
  points?: number;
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
      {points > 0 && (
        <div className={`${styles.row} ${styles.points}`}>
          <dt>포인트 사용</dt>
          <dd>−{formatWon(points)}</dd>
        </div>
      )}
      <div className={`${styles.row} ${styles.total}`}>
        <dt>결제 금액</dt>
        <dd>{formatWon(total - points)}</dd>
      </div>
    </dl>
  );
}
