"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import type { DiscoverItem } from "@/api/discover";
import { ShareCodeEntry } from "@/app/routine/components/ShareCodeEntry";
import { TIME_LABEL } from "@/app/routine/routineTime";
import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import { RoutineCover } from "@/components/RoutineCover/RoutineCover";
import { useDiscover } from "@/lib/data";

import styles from "./DiscoverFeed.module.css";

const count = new Intl.NumberFormat("ko-KR");
const endDate = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
});

const ALL = "전체";

function byline(item: DiscoverItem): string {
  if (!item.creatorName) return item.creatorRole ?? "유틴";
  return item.creatorRole
    ? `${item.creatorName} · ${item.creatorRole}`
    : item.creatorName;
}

function meta(item: DiscoverItem): string {
  const parts = [TIME_LABEL[item.time], `${item.stepCount}단계`];
  if (item.minutes) parts.push(`${item.minutes}분`);
  return parts.join(" · ");
}

/** 크리에이터 첫 글자 동그라미. 사진이 없는 시연 데이터라 그림을 지어내지 않는다. */
function Avatar({ name }: { name: string | null }) {
  return (
    <span className={styles.avatar} aria-hidden="true">
      {(name ?? "유").slice(0, 1)}
    </span>
  );
}

function EventCard({ item }: { item: DiscoverItem }) {
  const event = item.event;
  if (!event) return null;
  const best = event.products.reduce(
    (max, product) =>
      Math.max(
        max,
        product.price > 0 ? 1 - product.eventPrice / product.price : 0,
      ),
    0,
  );
  return (
    <li className={styles.eventItem}>
      <Link href={`/r/${item.code}` as Route} className={styles.event}>
        <span className={styles.eventKicker}>
          <Icon name="celebration" filled size="sm" />
          이벤트{event.partner ? ` · ${event.partner}` : ""}
        </span>
        <strong className={styles.eventHeadline}>{event.headline}</strong>
        <span className={styles.eventBy}>
          {item.creatorName ? `${item.creatorName}의 ${item.name}` : item.name}
        </span>
        <span className={styles.eventPerks}>
          {event.discountPct && (
            <span className={styles.perk}>
              제품 {event.products.length}개 최대{" "}
              {Math.round(best * 100) || event.discountPct}%
            </span>
          )}
          {event.pointMultiplier > 1 && (
            <span className={styles.perk}>
              포인트 {event.pointMultiplier}배
            </span>
          )}
        </span>
        {event.endsAt && (
          <span className={styles.eventUntil}>
            {endDate.format(new Date(event.endsAt))}까지
            {/* 실제로 담은 수만. 0이면 숫자를 그리지 않는다(지어낸 숫자로 보이지 않게). */}
            {item.copies > 0 && ` · ${count.format(item.copies)}명 참여`}
          </span>
        )}
      </Link>
    </li>
  );
}

function CreatorTile({ item }: { item: DiscoverItem }) {
  return (
    <li className={styles.tile}>
      <Link href={`/r/${item.code}` as Route} className={styles.tileLink}>
        <span className={styles.coverWrap}>
          <RoutineCover
            routine={{ time: item.time, condition: "" }}
            className={styles.cover}
          />
          <Avatar name={item.creatorName} />
        </span>
        <span className={styles.tileTitle}>{item.name}</span>
        <span className={styles.tileSub}>{byline(item)}</span>
        {item.copies > 0 && (
          <span className={styles.tileSub}>
            {count.format(item.copies)}명이 담음
          </span>
        )}
      </Link>
    </li>
  );
}

function Row({ item }: { item: DiscoverItem }) {
  return (
    <li>
      <Link href={`/r/${item.code}` as Route} className={styles.row}>
        <RoutineCover
          routine={{ time: item.time, condition: "" }}
          className={styles.rowCover}
        />
        <span className={styles.rowText}>
          <span className={styles.rowTitle}>
            {item.event && <span className={styles.rowBadge}>이벤트</span>}
            {item.name}
          </span>
          <span className={styles.rowSub}>
            {byline(item)} · {meta(item)}
          </span>
        </span>
        <Icon name="chevron_right" className={styles.chevron} />
      </Link>
    </li>
  );
}

/**
 * 둘러보기: 이벤트 플레이리스트 → 크리에이터 루틴 → 고민별 찾기 → 공유 코드.
 * 남의 루틴을 따라 하며 들어오는 길(유입)이자, 이벤트 제품을 할인가로 사는 길(수익)이다(계획서 D4).
 */
export function DiscoverFeed() {
  const discover = useDiscover();
  const [concern, setConcern] = useState(ALL);

  if (!discover.ready) return <DataState loading label="둘러보기" />;
  if (discover.error)
    return (
      <DataState
        error
        label="둘러보기"
        message={discover.errorMessage}
        onRetry={discover.retry}
      />
    );

  const { events, creators, picks } = discover.value;
  const everything = [...events, ...creators, ...picks];
  const concerns = [
    ALL,
    ...new Set(
      everything.flatMap((item) => (item.concern ? [item.concern] : [])),
    ),
  ];
  const filtered =
    concern === ALL
      ? everything
      : everything.filter((item) => item.concern === concern);

  return (
    <div className={styles.feed}>
      {events.length > 0 && (
        <section aria-labelledby="discover-events">
          <h2 id="discover-events" className={styles.heading}>
            진행 중인 이벤트
          </h2>
          <ul className={styles.eventRail}>
            {events.map((item) => (
              <EventCard key={item.code} item={item} />
            ))}
          </ul>
        </section>
      )}

      {creators.length > 0 && (
        <section aria-labelledby="discover-creators">
          <div className={styles.headRow}>
            <h2 id="discover-creators" className={styles.heading}>
              크리에이터 루틴
            </h2>
            <span className={styles.headHint}>담으면 내 루틴 탭에 생겨요</span>
          </div>
          <ul className={styles.shelf}>
            {creators.map((item) => (
              <CreatorTile key={item.code} item={item} />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="discover-concerns">
        <h2 id="discover-concerns" className={styles.heading}>
          고민별로 찾기
        </h2>
        <div className={styles.chips} role="group" aria-label="고민 고르기">
          {concerns.map((name) => (
            <button
              key={name}
              type="button"
              className={`${styles.chip} ${name === concern ? styles.chipOn : ""}`}
              aria-pressed={name === concern}
              onClick={() => setConcern(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {filtered.length > 0 ? (
          <ul className={styles.list}>
            {filtered.map((item) => (
              <Row key={item.code} item={item} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>아직 이 고민의 루틴이 없어요.</p>
        )}
      </section>

      <section className={styles.codeCard} aria-label="공유 코드">
        <ShareCodeEntry />
      </section>

      <p className={styles.note}>
        <Icon name="info" size="sm" />
        시연용 데이터예요. 크리에이터·제휴처·이벤트는 가상이에요.
      </p>
    </div>
  );
}
