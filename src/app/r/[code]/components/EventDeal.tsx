"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { PlaylistEvent } from "@/api/discover";
import { useShelfUsage } from "@/app/scan/hooks/useShelfUsage";
import { useCart } from "@/app/store/hooks/useCart";
import { Icon } from "@/components/Icon";
import { formatWon } from "@/lib/store/cart";

import styles from "./EventDeal.module.css";

const endDate = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
});

/**
 * 이벤트 플레이리스트의 제품을 할인가로 담는 칸(계획서 D4, 사용자 요청 2026-12-19 "이벤트 중인 플레이리스트에
 * 들어있는 제품들을 구매, 할인구매도"). 담은 줄에는 이벤트 코드가 붙고, 결제 때 서버가 이벤트가 열려 있는지
 * 다시 확인해 할인가로 계산한다. 버튼은 '모두 담기' 하나만 눈에 띄게(buttons.md).
 */
export function EventDeal({
  code,
  event,
}: {
  code: string;
  event: PlaylistEvent;
}) {
  const cart = useCart();
  /*
   * 내 화장대에 이미 있는 제품은 '모두 담기'에서 뺀다. 사 놓고 안 쓰는 화장품을 늘리지 않는 것이
   * 이 앱이 푸는 문제다. 다 써 가는 제품(needsRefill)은 다시 살 때라 남긴다. 한 줄씩 담기는 그대로 된다.
   */
  const { usage, settled } = useShelfUsage();
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  // 담김은 장바구니에서 읽는다(이 칸의 state 로 따로 들지 않는다). 다시 들어와도 맞고, 일부만 담겨도 표시가 어긋나지 않는다.
  const inCart = (productId: string) =>
    cart.lines.some(
      (line) => line.productId === productId && line.event === code,
    );

  function add(productIds: readonly string[]): boolean {
    for (const productId of productIds) {
      const result = cart.add(productId, 1, code);
      if (result !== "ok") {
        setError(
          result === "full"
            ? "장바구니가 가득 찼어요. 몇 개를 빼고 다시 담아 주세요."
            : "이 기기에 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.",
        );
        return false;
      }
    }
    setError(null);
    return true;
  }

  if (event.products.length === 0) return null;
  const shelfOf = (productId: string) =>
    usage.find((item) => item.productId === productId);
  const wanted = event.products.filter((product) => {
    const mine = shelfOf(product.productId);
    return !mine || mine.needsRefill;
  });
  const skipped = event.products.length - wanted.length;
  const total = wanted.reduce((sum, product) => sum + product.eventPrice, 0);
  const listTotal = wanted.reduce((sum, product) => sum + product.price, 0);

  return (
    <section className={styles.card} aria-labelledby="event-deal">
      <div className={styles.head}>
        <span className={styles.kicker}>
          <Icon name="celebration" filled size="sm" />
          {event.partner ?? "이벤트"}
        </span>
        <h2 id="event-deal" className={styles.title}>
          {event.headline}
        </h2>
        <p className={styles.perks}>
          {event.discountPct && <span>제품 {event.discountPct}% 할인</span>}
          {event.pointMultiplier > 1 && (
            <span>담고 루틴 하면 포인트 {event.pointMultiplier}배</span>
          )}
          {event.endsAt && (
            <span>{endDate.format(new Date(event.endsAt))}까지</span>
          )}
        </p>
      </div>

      <ul className={styles.list}>
        {event.products.map((product) => {
          const isAdded = inCart(product.productId);
          const mine = shelfOf(product.productId);
          return (
            <li key={product.productId} className={styles.row}>
              <Link
                href={`/store/${product.productId}` as Route}
                className={styles.product}
              >
                <span className={styles.brand}>{product.brand}</span>
                <span className={styles.name}>{product.name}</span>
                {mine && (
                  <span
                    className={mine.needsRefill ? styles.low : styles.owned}
                  >
                    {mine.needsRefill ? "다 써 가요" : "화장대에 있어요"}
                  </span>
                )}
                <span className={styles.prices}>
                  {product.eventPrice < product.price && (
                    <del className={styles.was}>{formatWon(product.price)}</del>
                  )}
                  <strong className={styles.now}>
                    {formatWon(product.eventPrice)}
                  </strong>
                </span>
              </Link>
              {/* 담은 뒤에는 눌러도 수량이 늘지 않는다(수량은 장바구니에서). 같은 버튼을 둬 포커스가 빠지지 않게. */}
              <button
                type="button"
                className={styles.add}
                onClick={
                  isAdded
                    ? undefined
                    : () => {
                        if (add([product.productId]))
                          setNotice(`${product.name} 담았어요.`);
                      }
                }
                aria-disabled={isAdded}
                aria-label={
                  isAdded
                    ? `${product.name} 담김`
                    : `${product.name} 이벤트가로 담기`
                }
              >
                <Icon name={isAdded ? "check" : "add"} />
              </button>
            </li>
          );
        })}
      </ul>

      {skipped > 0 && (
        <p className={styles.skipped}>
          {wanted.length > 0
            ? `화장대에 있는 ${skipped}개는 뺐어요.`
            : "모두 화장대에 있어요."}{" "}
          다 써 갈 때 알려 드릴게요.
        </p>
      )}
      {wanted.length > 0 && (
        <button
          type="button"
          className={styles.all}
          aria-disabled={!settled}
          onClick={
            // 화장대를 확인하기 전엔 무엇을 뺄지 몰라서 담지 않는다(가진 제품까지 담겼다)
            settled
              ? () => {
                  // 이미 이 이벤트로 담은 제품은 건너뛴다(다시 담으면 수량이 하나 더 늘었다).
                  const rest = wanted
                    .map((product) => product.productId)
                    .filter((productId) => !inCart(productId));
                  if (add(rest)) router.push("/store/cart");
                }
              : undefined
          }
        >
          <Icon name="shopping_bag" filled size="sm" />
          {settled ? (
            <>
              {skipped > 0 ? "필요한 제품만 담기" : "이벤트 제품 모두 담기"} ·{" "}
              {formatWon(total)}
              {total < listTotal && (
                <span className={styles.save}>
                  ({formatWon(listTotal - total)} 할인)
                </span>
              )}
            </>
          ) : (
            "화장대 확인 중…"
          )}
        </button>
      )}
      {/* 처음부터 있는 live 영역이어야 담은 직후 문구를 스크린리더가 읽는다(ItemDetail 과 같은 방식). */}
      <p className={styles.status} role="status">
        {notice}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <p className={styles.note}>시연용 이벤트예요. 실제 결제되지 않아요.</p>
    </section>
  );
}
