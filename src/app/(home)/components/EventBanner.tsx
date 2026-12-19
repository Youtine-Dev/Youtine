"use client";

import type { Route } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import { useDiscover } from "@/lib/data";

import styles from "./EventBanner.module.css";

const endDate = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
});

/**
 * 진행 중인 이벤트 플레이리스트 하나(둘러보기의 첫 이벤트). 없거나 못 불러오면 그리지 않는다(부가 정보).
 * 브랜드 색은 내용 레이어에 둔다(branding.md: 브랜드 표현은 콘텐츠로). 카드 전체가 링크다.
 */
export function EventBanner() {
  const discover = useDiscover();
  const item = discover.value.events[0];
  if (!discover.ready || discover.error || !item?.event) return null;
  const { event } = item;

  return (
    <Link href={`/r/${item.code}` as Route} className={styles.banner}>
      <span className={styles.kicker}>
        <Icon name="celebration" filled size="sm" />
        이벤트 플레이리스트
      </span>
      <strong className={styles.headline}>{event.headline}</strong>
      <span className={styles.by}>
        {item.creatorName ? `${item.creatorName}의 ${item.name}` : item.name}
      </span>
      <span className={styles.perks}>
        {event.discountPct && (
          <span className={styles.perk}>제품 {event.discountPct}% 할인</span>
        )}
        {event.pointMultiplier > 1 && (
          <span className={styles.perk}>포인트 {event.pointMultiplier}배</span>
        )}
        {event.endsAt && (
          <span className={styles.until}>
            {endDate.format(new Date(event.endsAt))}까지
          </span>
        )}
      </span>
      <Icon name="chevron_right" className={styles.chevron} />
    </Link>
  );
}
