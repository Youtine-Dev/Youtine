"use client";

import Link from "next/link";
import { useState } from "react";

import { DataState } from "@/components/DataState/DataState";
import { EmptyState } from "@/components/EmptyState/EmptyState";
import { Icon } from "@/components/Icon";
import { cartSummary, formatWon, linePrices } from "@/lib/store/cart";

import { ItemLine } from "../../components/ItemLine";
import { OrderSummary } from "../../components/OrderSummary";
import { PriceTag } from "../../components/PriceTag";
import { QtyStepper } from "../../components/QtyStepper";
import { useCart } from "../../hooks/useCart";
import { useEventPrices, useStoreItemsByIds } from "../../hooks/useStoreData";
import styles from "./CartView.module.css";

/**
 * 장바구니 — 저장된 건 `{ productId, qty }` 뿐이고 이름·가격은 **지금 값**을 서버에서 다시 받는다.
 * 진열에서 내려간 상품은 응답에서 빠진다 → 결제 전에 빼 달라고 한다(서버가 그런 주문을 400 으로 거절).
 */
export function CartView() {
  const cart = useCart();
  const prices = useStoreItemsByIds(cart.lines.map((line) => line.productId));
  // 이벤트로 담은 줄은 이벤트가(015). 미리보기일 뿐, 결제 금액은 서버가 다시 계산한다.
  const events = useEventPrices();
  const [saveFailed, setSaveFailed] = useState(false);

  if (!cart.ready) return <DataState loading label="장바구니" />;
  if (cart.lines.length === 0) {
    return (
      <EmptyState
        icon="shopping_bag"
        title="장바구니가 비어 있어요"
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
  // 이벤트 줄은 이벤트 가격표가 있어야 값을 안다. 받기 전·실패한 빈 표를 '이벤트가 끝났다'로 그리지 않는다.
  if (
    cart.lines.some((line) => line.event) &&
    (!events.ready || events.error)
  ) {
    return (
      <DataState
        loading={!events.ready}
        error={events.error}
        message={events.message}
        onRetry={events.retry}
        label="이벤트 가격"
      />
    );
  }

  const byId = new Map(prices.value.map((item) => [item.productId, item]));
  const { prices: effective, eventEnded } = linePrices(
    cart.lines,
    byId,
    events.value,
  );
  const summary = cartSummary(cart.lines, effective);
  const write = (ok: boolean) => setSaveFailed(!ok);

  return (
    <>
      <ul className={styles.card}>
        {cart.lines.map((line) => {
          const item = byId.get(line.productId);
          if (!item) {
            return (
              <li key={line.productId} className={styles.gone}>
                <Icon name="block" className={styles.goneIcon} />
                <span className={styles.goneText}>
                  지금은 판매하지 않는 상품이에요
                </span>
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => write(cart.remove([line.productId]))}
                >
                  빼기
                </button>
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
              meta={
                <>
                  <PriceTag
                    price={effective.get(line.productId)?.price ?? item.price}
                    listPrice={
                      effective.get(line.productId)?.listPrice ?? item.listPrice
                    }
                  />
                  {effective.get(line.productId)?.event && (
                    <span className={styles.eventTag}>이벤트가</span>
                  )}
                  {eventEnded.includes(line.productId) && (
                    <span className={styles.eventEnded}>
                      이벤트가 끝나 원래 가격이에요
                    </span>
                  )}
                </>
              }
            >
              <QtyStepper
                value={line.qty}
                onChange={(qty) => write(cart.setQty(line.productId, qty))}
                label={item.name}
              />
              <span className={styles.lineEnd}>
                <strong className={styles.lineTotal}>
                  {formatWon(
                    (effective.get(line.productId)?.price ?? item.price) *
                      line.qty,
                  )}
                </strong>
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label={`${item.name} 빼기`}
                  onClick={() => write(cart.remove([line.productId]))}
                >
                  <Icon name="delete" size="sm" />
                </button>
              </span>
            </ItemLine>
          );
        })}
      </ul>

      {saveFailed && (
        <p className={styles.error} role="alert">
          <Icon name="error" size="sm" />이 기기에 저장하지 못했어요. 브라우저
          저장 공간을 확인해 주세요.
        </p>
      )}

      <OrderSummary
        listTotal={summary.listTotal}
        saved={summary.saved}
        total={summary.total}
      />

      {summary.missing.length > 0 ? (
        <div className={styles.blocked} role="status">
          <p>판매하지 않는 상품을 빼야 결제할 수 있어요.</p>
          <button
            type="button"
            className={styles.cta}
            onClick={() => write(cart.remove(summary.missing))}
          >
            판매하지 않는 상품 빼기
          </button>
        </div>
      ) : (
        <Link href="/store/checkout" className={styles.cta}>
          {formatWon(summary.total)} 결제하기
        </Link>
      )}
    </>
  );
}
