"use client";

import type { Route } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import { useDiscover, usePoints } from "@/lib/data";
import { formatWon } from "@/lib/store/cart";

import styles from "./StoreTop.module.css";

const won = new Intl.NumberFormat("ko-KR");

/**
 * 상점 맨 위(검색·필터가 없을 때만): 내 포인트 + 이벤트 특가.
 * 루틴으로 모은 포인트가 곧 할인이라는 걸 상점에서 바로 보이게 한다(계획서 D3·D6).
 * 이벤트 제품은 이벤트 플레이리스트 화면에서 할인가로 담는다(가격 규칙이 한 곳에 있게).
 */
export function StoreTop() {
  const points = usePoints();
  const discover = useDiscover();
  const deals = discover.value.events.flatMap((item) =>
    (item.event?.products ?? []).map((product) => ({
      ...product,
      code: item.code,
      pct: item.event?.discountPct ?? null,
    })),
  );

  return (
    <div className={styles.top}>
      <Link href="/store/points" className={styles.points}>
        <Icon name="toll" filled className={styles.pointsIcon} />
        <span className={styles.pointsText}>
          <span>내 포인트</span>
          <strong>
            {points.ready && !points.error
              ? `${won.format(points.value.balance)}P`
              : "-"}
          </strong>
        </span>
        <span className={styles.pointsHint}>루틴 1번 +20P</span>
        <Icon name="chevron_right" className={styles.chevron} />
      </Link>

      {deals.length > 0 && (
        <section aria-labelledby="store-deals">
          <div className={styles.head}>
            <h2 id="store-deals" className={styles.heading}>
              이벤트 특가
            </h2>
            <Link href="/discover" className={styles.more}>
              이벤트 보기
            </Link>
          </div>
          <ul className={styles.rail}>
            {deals.map((deal) => (
              <li
                key={`${deal.code}:${deal.productId}`}
                className={styles.deal}
              >
                <Link
                  href={`/r/${deal.code}` as Route}
                  className={styles.dealLink}
                >
                  {deal.pct && (
                    <span className={styles.badge}>{deal.pct}%</span>
                  )}
                  <span className={styles.brand}>{deal.brand}</span>
                  <span className={styles.name}>{deal.name}</span>
                  <span className={styles.prices}>
                    {/* 할인 없는 이벤트(포인트 배수만)는 이벤트가 = 판매가. 같은 값에 취소선을 긋지 않는다(EventDeal 과 같은 규칙). */}
                    {deal.eventPrice < deal.price && (
                      <del>{formatWon(deal.price)}</del>
                    )}
                    <strong>{formatWon(deal.eventPrice)}</strong>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
