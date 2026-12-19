"use client";

import Link from "next/link";
import { useState } from "react";

import type { StoreOrder, StoreOrderItem } from "@/api/store";
import { toMessage } from "@/app/scan/hooks/useProductRegister";
import { startNewBottle } from "@/app/scan/hooks/useShelfUsage";
import { DataState } from "@/components/DataState/DataState";
import { EmptyState } from "@/components/EmptyState/EmptyState";
import { Icon } from "@/components/Icon";
import { addProduct, useProducts } from "@/lib/data";
import { formatWon, orderNumber } from "@/lib/store/cart";

import { ItemLine } from "../../components/ItemLine";
import { useStoreOrders } from "../../hooks/useStoreData";
import styles from "./OrderList.module.css";

const ORDERED_AT = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function OrderList({ placedId }: { placedId: string | null }) {
  const orders = useStoreOrders();

  if (!orders.ready || orders.error) {
    return (
      <DataState
        loading={!orders.ready}
        error={Boolean(orders.error)}
        message={orders.error}
        onRetry={orders.retry}
        label="주문 내역"
      />
    );
  }
  if (orders.value.length === 0) {
    return (
      <EmptyState
        icon="receipt_long"
        title="아직 주문이 없어요"
        text="주문하면 여기에 기록돼요."
        ctaHref="/store"
        ctaLabel="상점 둘러보기"
      />
    );
  }

  const placed = placedId
    ? orders.value.find((order) => order.id === placedId)
    : undefined;
  const rest = orders.value.filter((order) => order !== placed);
  // 서버는 같은 상품 이미지를 응답에 한 번만 싣는다 — 상품 id 로 다시 잇는다.
  const images = new Map<string, string>();
  for (const order of orders.value) {
    for (const item of order.items) {
      if (item.image && !images.has(item.productId)) {
        images.set(item.productId, item.image);
      }
    }
  }

  return (
    <>
      {placed && (
        <section className={styles.done} aria-labelledby="order-done">
          <Icon name="check_circle" filled className={styles.doneIcon} />
          <h2 id="order-done" className={styles.doneTitle}>
            주문이 완료됐어요
          </h2>
          <p className={styles.doneMeta}>
            주문번호 {orderNumber(placed.id)}
            <br />
            시연 결제라 실제로 결제되지 않았어요.
          </p>
          <OrderItems order={placed} images={images} />
          <PaidTotal order={placed} />
          <Link href="/store" className={styles.more}>
            쇼핑 계속하기
          </Link>
        </section>
      )}

      {rest.length > 0 && (
        // 완료 카드가 없으면 제목이 PageHeader 의 '주문 내역'과 겹친다 — 그땐 붙이지 않는다(요청 17).
        <section
          className={styles.history}
          aria-labelledby={placed ? "order-history" : undefined}
        >
          {placed && (
            <h2 id="order-history" className={styles.historyTitle}>
              지난 주문
            </h2>
          )}
          <ul className={styles.orders}>
            {rest.map((order) => (
              <li key={order.id} className={styles.order}>
                <p className={styles.orderHead}>
                  <time dateTime={order.createdAt}>
                    {ORDERED_AT.format(new Date(order.createdAt))}
                  </time>
                  <span className={styles.orderNo}>
                    {orderNumber(order.id)}
                  </span>
                </p>
                <OrderItems order={order} images={images} />
                <PaidTotal order={order} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/**
 * 실제로 낸 돈. 서버 `total` 은 포인트를 빼기 전 상품 합계라(api/store.ts) 그대로 쓰면
 * 포인트로 결제한 주문이 결제 화면보다 비싸게 보였다(검토 확정).
 */
function PaidTotal({ order }: { order: StoreOrder }) {
  return (
    <>
      {order.pointsUsed > 0 && (
        <p className={styles.pointsUsed}>
          <span>포인트 사용</span>−{formatWon(order.pointsUsed)}
        </p>
      )}
      <p className={styles.total}>
        <span>결제 금액</span>
        {formatWon(order.total - order.pointsUsed)}
      </p>
    </>
  );
}

function OrderItems({
  order,
  images,
}: {
  order: StoreOrder;
  images: ReadonlyMap<string, string>;
}) {
  return (
    <ul className={styles.items}>
      {order.items.map((item) => (
        <ItemLine
          key={item.productId}
          productId={item.productId}
          name={item.name}
          brand={item.brand}
          image={item.image ?? images.get(item.productId)}
          category={item.category ?? ""}
          meta={`${formatWon(item.unitPrice)} × ${item.qty}개`}
        >
          <ShelfAddButton item={item} />
        </ItemLine>
      ))}
    </ul>
  );
}

/**
 * 산 제품을 내 선반에 — 기존 선반 추가 경로(`addProduct`, 인기 제품 모달과 같다)를 그대로 쓴다.
 * 성분은 빈 배열로 보낸다: 서버 UPSERT 가 (이름, 브랜드)로 카탈로그의 같은 행을 찾아 잇고,
 * 빈 배열로는 기존 성분을 덮지 않는다(`shouldReplaceIngredients`).
 */
function ShelfAddButton({ item }: { item: StoreOrderItem }) {
  const shelf = useProducts();
  const [state, setState] = useState<"idle" | "pending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  /** 원래 선반에 있던 제품(재구매) — 이 화면에서 방금 담은 것과 구분한다. */
  const wasOnShelf = shelf.value.some((p) => p.id === item.productId);
  const onShelf = state === "done" || wasOnShelf;

  async function add() {
    setState("pending");
    setError(null);
    try {
      await addProduct({
        productName: item.name,
        productCompany: item.brand || undefined,
        category: item.category ?? "미분류",
        ingredients: [],
      });
      setState("done");
    } catch (cause: unknown) {
      setError(toMessage(cause, "선반에 담지 못했어요"));
      setState("idle");
    }
  }

  return (
    <>
      {/* 담은 뒤에도 같은 버튼 요소를 둔다 — 갈아 끼우면 포커스가 body 로 빠진다(m23). */}
      <button
        type="button"
        className={onShelf ? styles.shelfDone : styles.shelfAdd}
        onClick={onShelf || state === "pending" ? undefined : add}
        aria-disabled={onShelf || state === "pending"}
      >
        <Icon
          name={onShelf ? "check" : "inventory_2"}
          size="sm"
          filled={!onShelf}
        />
        {onShelf
          ? "선반에 있어요"
          : state === "pending"
            ? "담는 중…"
            : "선반에 담기"}
      </button>
      {error && (
        <span className={styles.shelfError} role="alert">
          {error}
        </span>
      )}
      {/* 다시 산 제품 — 새 병을 열면 남은 양을 새로 센다(요청 4). 자동으로 하지 않는다:
          사는 날과 새 병을 여는 날은 다르다. */}
      {/* 이 화면에서 방금 담은 제품은 새 병이 아니다 — 담자마자 선반 목록이 갱신돼 wasOnShelf 가 켜진다. */}
      {wasOnShelf && state !== "done" && (
        <NewBottleButton productId={item.productId} />
      )}
    </>
  );
}

function NewBottleButton({ productId }: { productId: string }) {
  const [state, setState] = useState<"idle" | "pending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setState("pending");
    setError(null);
    try {
      await startNewBottle(productId);
      setState("done");
    } catch (cause: unknown) {
      setError(toMessage(cause, "새 병으로 바꾸지 못했어요"));
      setState("idle");
    }
  }

  return (
    <>
      <button
        type="button"
        className={state === "done" ? styles.shelfDone : styles.shelfAdd}
        onClick={state === "idle" ? start : undefined}
        aria-disabled={state !== "idle"}
      >
        <Icon
          name={state === "done" ? "check" : "autorenew"}
          size="sm"
          filled={state !== "done"}
        />
        {state === "done"
          ? "새 병으로 셀게요"
          : state === "pending"
            ? "바꾸는 중…"
            : "새 병 시작"}
      </button>
      {error && (
        <span className={styles.shelfError} role="alert">
          {error}
        </span>
      )}
    </>
  );
}
