"use client";

import Link from "next/link";

import { Icon } from "@/components/Icon";

import { useCart } from "../hooks/useCart";
import styles from "./CartButton.module.css";

/** 장바구니로 가는 둥근 버튼 + 담긴 수량 배지. 수량은 기기 저장소에서 읽어 서버 렌더 땐 비어 있다. */
export function CartButton() {
  const cart = useCart();
  const count = cart.ready ? cart.count : 0;

  return (
    <Link
      href="/store/cart"
      className={styles.button}
      aria-label={count > 0 ? `장바구니, ${count}개 담김` : "장바구니"}
    >
      <Icon name="shopping_bag" />
      {count > 0 && (
        <span className={styles.badge} aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
