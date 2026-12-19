"use client";

import Image from "next/image";
import { useState } from "react";

import { Icon } from "@/components/Icon";
import type { StoreCategoryKey } from "@/lib/store/catalog";
import { stepIcon } from "@/lib/stepIcon";

import styles from "./ItemImage.module.css";

/**
 * 상품 사진 — **카테고리 색 받침** 위에 올린다(토너·클렌징 하늘, 세럼·선 버터, 크림 세이지, 마스크 블러시).
 * 받침 색이 곧 카테고리 표시라 그리드를 훑을 때 종류가 먼저 보인다(장식이 아니라 정보).
 * 사진이 없거나 깨지면 카테고리 아이콘으로 폴백한다(ProductCard 와 같은 방식).
 */
export function ItemImage({
  image,
  category,
  categoryKey,
  size = "fill",
  badge,
}: {
  image?: string;
  /** 아이콘 폴백용 원문 카테고리 */
  category: string;
  categoryKey: StoreCategoryKey | null;
  /** fill = 부모 폭을 채우는 정사각형, sm = 64px 썸네일 */
  size?: "fill" | "sm";
  badge?: string;
}) {
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);

  return (
    <span
      className={`${styles.plate} ${styles[size]}`}
      data-tone={categoryKey ?? "etc"}
    >
      {image && image !== brokenSrc ? (
        <span className={styles.frame}>
          {/* 이미 축소된 data URL 이라 next/image 최적화가 필요 없다. */}
          <Image
            src={image}
            alt=""
            fill
            sizes={size === "sm" ? "64px" : "(min-width: 1024px) 25vw, 50vw"}
            unoptimized
            className={styles.image}
            onError={() => setBrokenSrc(image)}
          />
        </span>
      ) : (
        <Icon name={stepIcon(category)} filled className={styles.icon} />
      )}
      {badge && <span className={styles.badge}>{badge}</span>}
    </span>
  );
}
