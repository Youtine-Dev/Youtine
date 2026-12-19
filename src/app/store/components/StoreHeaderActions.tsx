import Link from "next/link";

import { Icon } from "@/components/Icon";

import { CartButton } from "./CartButton";
import styles from "./CartButton.module.css";

/** 상단바 오른쪽(종 앞)에 들어가는 상점 버튼 — 주문 내역 · 장바구니. 상점 목록에서만 넘긴다. */
export function StoreHeaderActions() {
  return (
    <>
      <Link
        href="/store/orders"
        className={styles.button}
        aria-label="주문 내역"
      >
        <Icon name="receipt_long" />
      </Link>
      <CartButton />
    </>
  );
}
