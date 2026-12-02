import Link from "next/link";
import type { ReactNode } from "react";

import { storeCategory } from "@/lib/store/catalog";

import { ItemImage } from "./ItemImage";
import styles from "./ItemLine.module.css";

/**
 * 상품 한 줄 — 장바구니·결제·주문 내역이 같이 쓴다. 사진·이름은 상세로 가는 링크(주문 내역에선 곧 재구매 길).
 * `children` 은 줄 아래 칸(수량 조절·선반 담기 등).
 */
export function ItemLine({
  productId,
  name,
  brand,
  image,
  category,
  meta,
  children,
}: {
  productId: string;
  name: string;
  brand: string;
  image?: string;
  category: string;
  /** 이름 아래 한 줄(단가·수량 등) */
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className={styles.line}>
      {/* 사진+글자 전체가 링크 하나 — 이름 글자만 누르게 하면 누름 영역이 한 줄(21px)뿐이다. */}
      <Link href={`/store/${productId}`} className={styles.link}>
        <ItemImage
          image={image}
          category={category}
          categoryKey={storeCategory({ category, name })}
          size="sm"
        />
        <span className={styles.text}>
          {brand && <span className={styles.brand}>{brand}</span>}
          <span className={styles.name}>{name}</span>
          {meta && <span className={styles.meta}>{meta}</span>}
        </span>
      </Link>
      {children && <div className={styles.extra}>{children}</div>}
    </li>
  );
}
