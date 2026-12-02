"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "swr";

import { createStoreOrder, type StoreOrder } from "@/api/store";
import { toMessage } from "@/app/scan/hooks/useProductRegister";
import { DataState } from "@/components/DataState/DataState";
import { EmptyState } from "@/components/EmptyState/EmptyState";
import { Icon } from "@/components/Icon";
import { cartSummary, formatWon, type CartLine } from "@/lib/store/cart";

import { ItemLine } from "../../components/ItemLine";
import { OrderSummary } from "../../components/OrderSummary";
import { useCart } from "../../hooks/useCart";
import { ORDERS_KEY, useStoreItemsByIds } from "../../hooks/useStoreData";
import styles from "./CheckoutView.module.css";

/**
 * 모의 결제 — 버튼을 누르면 주문이 '결제 완료'로 저장될 뿐 돈이 오가지 않는다(결정 Q1).
 * 화면의 금액은 미리보기다. **실제 금액은 서버가 DB 가격으로 다시 계산**하고, 응답의 total 이 진짜다.
 */
export function CheckoutView({ direct }: { direct: CartLine | null }) {
  const cart = useCart();
  const router = useRouter();
  const lines = direct ? [direct] : cart.lines;
  const prices = useStoreItemsByIds(lines.map((line) => line.productId));
  const [pending, setPending] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 결제 직후 장바구니가 비며 "비어 있어요"가 번쩍이지 않게 — 이동이 끝날 때까지 이 문구만.
  if (paid) return <DataState loading label="주문 완료 화면" />;
  if (!direct && !cart.ready) return <DataState loading label="장바구니" />;
  if (lines.length === 0) {
    return (
      <EmptyState
        icon="shopping_bag"
        title="결제할 상품이 없어요"
        text="상점에서 상품을 담아 보세요."
        ctaHref="/store"
        ctaLabel="상점 둘러보기"
      />
    );
  }
  if (!prices.ready || prices.error) {
    return (
      <DataState
        loading={!prices.ready}
        error={Boolean(prices.error)}
        message={prices.error}
        onRetry={prices.retry}
        label="가격"
      />
    );
  }

  const byId = new Map(prices.value.map((item) => [item.productId, item]));
  const summary = cartSummary(lines, byId);
  const blocked = summary.missing.length > 0;

  async function pay() {
    setPending(true);
    setError(null);
    try {
      // 가격은 보내지 않는다 — 서버가 DB 가격으로 다시 계산한다.
      const order = await createStoreOrder({
        items: lines.map(({ productId, qty }) => ({ productId, qty })),
      });
      // 완료 화면이 이 주문을 바로 찾게 캐시 맨 앞에 넣는다(그 화면이 마운트되며 다시 받는다).
      await mutate<StoreOrder[]>(
        ORDERS_KEY,
        (old) => [order, ...(old ?? []).filter((o) => o.id !== order.id)],
        { revalidate: false },
      );
      setPaid(true);
      // 바로 구매는 장바구니를 건드리지 않는다 — 담아 둔 같은 상품이 사라지면 안 된다.
      if (!direct) cart.remove(lines.map((line) => line.productId));
      router.replace(`/store/orders?placed=${order.id}`);
    } catch (cause: unknown) {
      setError(toMessage(cause, "결제하지 못했어요"));
      setPending(false);
    }
  }

  return (
    <>
      <section className={styles.card} aria-labelledby="checkout-items">
        <h2 id="checkout-items" className={styles.title}>
          주문 상품 {lines.length}개
        </h2>
        <ul className={styles.lines}>
          {lines.map((line) => {
            const item = byId.get(line.productId);
            if (!item) {
              return (
                <li key={line.productId} className={styles.gone}>
                  <Icon name="block" size="sm" />
                  지금은 판매하지 않는 상품이에요
                </li>
              );
            }
            return (
              <ItemLine
                key={line.productId}
                productId={item.productId}
                name={item.name}
                brand={item.brand}
                image={item.image}
                category={item.category}
                meta={`${formatWon(item.price)} × ${line.qty}개`}
              />
            );
          })}
        </ul>
      </section>

      <OrderSummary
        listTotal={summary.listTotal}
        saved={summary.saved}
        total={summary.total}
      />

      <p className={styles.mock}>
        <Icon name="info" size="sm" />
        시연 결제 — 실제 결제되지 않아요
      </p>

      {error && (
        <p className={styles.error} role="alert">
          <Icon name="error" size="sm" />
          {error}
        </p>
      )}

      {blocked ? (
        <p className={styles.error} role="alert">
          <Icon name="error" size="sm" />
          판매하지 않는 상품이 있어 결제할 수 없어요.
          {direct ? "" : " 장바구니에서 빼 주세요."}
        </p>
      ) : (
        // disabled 를 쓰지 않는다 — 누른 순간 비활성이 되면 포커스가 body 로 빠진다(m23).
        <button
          type="button"
          className={styles.pay}
          onClick={pending ? undefined : pay}
          aria-disabled={pending}
        >
          {pending ? (
            <>
              <Icon name="progress_activity" className={styles.spinner} />
              결제하는 중…
            </>
          ) : (
            `${formatWon(summary.total)} 결제하기`
          )}
        </button>
      )}
    </>
  );
}
