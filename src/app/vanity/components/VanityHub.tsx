"use client";

import type { Route } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import { usePoints, useProducts, useSkinProfile } from "@/lib/data";
import { useMeds } from "@/lib/meds/useMeds";

import styles from "./VanityHub.module.css";

const won = new Intl.NumberFormat("ko-KR");

type RowProps = {
  href: Route;
  icon: string;
  tone: "tint" | "blue" | "pink" | "points" | "gray";
  title: string;
  detail?: string;
};

/** 그룹 목록의 한 줄(lists-and-tables.md): 색 아이콘 사각형 · 제목 · 오른쪽 값 · 꺾쇠. */
function Row({ href, icon, tone, title, detail }: RowProps) {
  return (
    <li>
      <Link href={href} className={styles.row}>
        <span
          className={`${styles.rowIcon} ${styles[tone]}`}
          aria-hidden="true"
        >
          <Icon name={icon} filled size="sm" />
        </span>
        <span className={styles.rowTitle}>{title}</span>
        <span className={styles.rowDetail}>{detail}</span>
        <Icon name="chevron_right" className={styles.chevron} />
      </Link>
    </li>
  );
}

/**
 * 화장대(2026-12-19 새 탭, 계획서 D2): 내 피부와 내 물건이 모이는 곳.
 * 위: 내 피부 요약(피부 타입·고민 칩) → 아래: 그룹 목록(제품·약·리포트·포인트·주문).
 * 제품 추가는 행동이라 탭이 아니라 이 화면의 버튼이다(tab-bars.md).
 */
export function VanityHub() {
  const profile = useSkinProfile();
  const products = useProducts();
  const meds = useMeds();
  const points = usePoints();

  const skinType = profile.value?.skinType ?? null;
  const concerns = profile.value?.skinConcerns ?? [];
  const warnCount = products.value.filter(
    (product) => (product.warnings ?? []).length > 0,
  ).length;

  return (
    <div className={styles.hub}>
      <Link href="/concern" className={styles.skin}>
        <span className={styles.skinHead}>
          <span className={styles.skinLabel}>내 피부</span>
          <Icon name="chevron_right" className={styles.skinChevron} />
        </span>
        {profile.ready && (skinType || concerns.length > 0) ? (
          <span className={styles.chips}>
            {skinType && <span className={styles.typeChip}>{skinType}</span>}
            {concerns.map((concern) => (
              <span key={concern} className={styles.chip}>
                {concern}
              </span>
            ))}
          </span>
        ) : (
          <span className={styles.skinEmpty}>
            피부 타입과 고민을 알려 주면 루틴이 더 잘 맞아요
          </span>
        )}
      </Link>

      <Link href={"/scan?tab=add" as Route} className={styles.add}>
        <Icon name="add_a_photo" filled />
        <span className={styles.addText}>
          <strong>화장품 등록</strong>
          <span>성분표를 찍거나 이름으로 찾아요</span>
        </span>
      </Link>

      <section aria-labelledby="vanity-mine">
        <h2 id="vanity-mine" className={styles.groupHeader}>
          내 물건
        </h2>
        <ul className={styles.group}>
          <Row
            href={"/scan?tab=shelf" as Route}
            icon="shelves"
            tone="tint"
            title="내 선반"
            detail={
              products.ready && !products.error
                ? `${products.value.length}개${warnCount > 0 ? ` · 주의 ${warnCount}` : ""}`
                : undefined
            }
          />
          <Row
            href={"/concern#meds" as Route}
            icon="medication"
            tone="blue"
            title="바르는 약"
            detail={
              meds.ready && !meds.error ? `${meds.value.length}개` : undefined
            }
          />
          <Row
            href={"/scan?tab=report" as Route}
            icon="insights"
            tone="pink"
            title="선반 리포트"
            detail="성분 궁합"
          />
          <Row
            href={"/scan?tab=popular" as Route}
            icon="local_fire_department"
            tone="gray"
            title="많이 담는 제품"
          />
        </ul>
      </section>

      <section aria-labelledby="vanity-reward">
        <h2 id="vanity-reward" className={styles.groupHeader}>
          포인트와 주문
        </h2>
        <ul className={styles.group}>
          <Row
            href={"/store/points" as Route}
            icon="toll"
            tone="points"
            title="포인트"
            detail={
              points.ready && !points.error
                ? `${won.format(points.value.balance)}P`
                : undefined
            }
          />
          <Row
            href={"/store/orders" as Route}
            icon="receipt_long"
            tone="gray"
            title="주문 내역"
          />
        </ul>
      </section>
    </div>
  );
}
