"use client";

import Link from "next/link";

import { Icon } from "@/components/Icon";
import { InfoTip } from "@/components/InfoTip/InfoTip";

import { useStoreRecommendations } from "../hooks/useStoreData";
import styles from "./RecommendShelf.module.css";
import { StoreItemCard } from "./StoreItemCard";

/**
 * 상점 첫 화면의 '내 고민 성분' 가로 칸(2026-12-02, 결정: docs/plans/2026-12-02-store-recommend).
 * 루틴 탭 플레이리스트 칸과 같은 모양: 가로로 넘긴다.
 *
 * ⛔ 광고로 읽힐 수 있는 자리라 **고민 이름(질병명)·효능을 쓰지 않는다**(화장품법 제13조, Q3).
 *    카드엔 상품에 든 성분 이름만("○○ 포함"), 고민과 성분의 관계 설명은 '내 고민' 탭(정보 화면) 몫이다.
 * 불러오기 실패·결과 없음이면 칸을 숨긴다. 상점 본 목록을 막지 않는다.
 */
export function RecommendShelf() {
  const recommendations = useStoreRecommendations();
  if (!recommendations.ready || recommendations.error) return null;

  const { hasConcerns, items } = recommendations.value;
  if (!hasConcerns) {
    return (
      <Link href="/concern" className={styles.prompt}>
        <Icon name="spa" filled size="sm" />
        <span>내 고민을 고르면 맞는 성분이 든 상품을 모아 드려요</span>
        <Icon name="chevron_right" size="sm" className={styles.promptArrow} />
      </Link>
    );
  }
  if (items.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="recommend-title">
      <div className={styles.head}>
        <h2 id="recommend-title" className={styles.title}>
          내 고민 성분
        </h2>
        <InfoTip label="내 고민 성분 상품이란">
          <p>
            내 고민 탭에서 고른 피부 고민과 관련해 알려진 성분이 들어 있는
            상품이에요.
          </p>
          <p>이미 선반에 있는 상품은 빼요. 효과를 보장하지 않아요.</p>
        </InfoTip>
      </div>
      <ul className={styles.shelf}>
        {items.map((item) => (
          <StoreItemCard
            key={item.productId}
            item={item}
            note={`${item.matched.slice(0, 2).join(" · ")} 포함`}
            warn={
              item.cautions.length > 0
                ? `주의 성분 ${item.cautions.join(" · ")}`
                : undefined
            }
          />
        ))}
      </ul>
    </section>
  );
}
