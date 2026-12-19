"use client";

import Form from "next/form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { DataState } from "@/components/DataState/DataState";
import { EmptyState } from "@/components/EmptyState/EmptyState";
import { Icon } from "@/components/Icon";
import {
  isStoreCategoryKey,
  isStoreSort,
  STORE_CATEGORY_LABELS,
  STORE_SORTS,
  type CatalogQuery,
} from "@/lib/store/catalog";

import { useStoreBrands, useStoreItems } from "../hooks/useStoreData";
// 주문 내역 버튼도 장바구니 버튼과 같은 둥근 모양이다.
import styles from "./StoreBrowser.module.css";
import { RecommendShelf } from "./RecommendShelf";
import { StoreItemCard } from "./StoreItemCard";

/**
 * 필터 상태는 **URL 에만 산다**(`/store?q=&brand=&category=&sort=`) — 스캔 탭과 같은 원칙.
 * 뒤로가기가 필터를 되돌리고, 상세에서 브랜드를 누르면 그 브랜드 진열로 바로 온다.
 */
function storeHref(query: CatalogQuery, patch: Partial<CatalogQuery>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...patch })) {
    if (typeof value === "string" && value) params.set(key, value);
  }
  const search = params.toString();
  return search ? (`/store?${search}` as const) : "/store";
}

const CATEGORY_KEYS = Object.keys(STORE_CATEGORY_LABELS).filter(
  isStoreCategoryKey,
);

export function StoreBrowser({ query }: { query: CatalogQuery }) {
  const router = useRouter();
  const items = useStoreItems(query);
  const brands = useStoreBrands();
  const filtered = Boolean(query.q || query.brand || query.category);

  return (
    <>
      {/* 화면 제목은 숨은 h1(TopAppBar)과 바텀탭이 이미 말한다 — 다른 탭처럼 보이는 제목을 두지 않는다(요청 17). */}
      {/* next/form — GET 제출이 클라이언트 이동으로 URL 검색 파라미터만 바꾼다. 다른 필터는 hidden 으로 유지. */}
      <Form action="/store" className={styles.search} role="search">
        <Icon name="search" className={styles.searchIcon} />
        <input
          // 다른 필터 칩을 눌러 q 가 바뀌면 입력칸도 따라가게 다시 마운트한다.
          key={query.q ?? ""}
          type="search"
          name="q"
          defaultValue={query.q}
          maxLength={100}
          enterKeyHint="search"
          placeholder="제품명·브랜드"
          aria-label="상품 검색"
          className={styles.input}
        />
        {query.brand && (
          <input type="hidden" name="brand" value={query.brand} />
        )}
        {query.category && (
          <input type="hidden" name="category" value={query.category} />
        )}
        {query.sort && <input type="hidden" name="sort" value={query.sort} />}
        <button type="submit" className={styles.searchButton}>
          검색
        </button>
      </Form>

      {brands.value.length > 0 && (
        <nav className={styles.chipRow} aria-label="제조사">
          <Chip
            href={storeHref(query, { brand: undefined })}
            active={!query.brand}
          >
            전체 브랜드
          </Chip>
          {brands.value.map(({ brand, count }) => (
            <Chip
              key={brand}
              href={storeHref(query, { brand })}
              active={query.brand === brand}
            >
              {brand}
              <span className={styles.chipCount}>{count}</span>
            </Chip>
          ))}
        </nav>
      )}

      <nav className={styles.chipRow} aria-label="카테고리">
        <Chip
          href={storeHref(query, { category: undefined })}
          active={!query.category}
          tone="category"
        >
          전체
        </Chip>
        {CATEGORY_KEYS.map((key) => (
          <Chip
            key={key}
            href={storeHref(query, { category: key })}
            active={query.category === key}
            tone="category"
          >
            {STORE_CATEGORY_LABELS[key]}
          </Chip>
        ))}
      </nav>

      {/* 검색·필터가 걸려 있으면 숨긴다. 걸러 낸 목록과 섞이지 않게 */}
      {!filtered && <RecommendShelf />}

      <div className={styles.toolbar}>
        <p className={styles.count} role="status">
          {items.ready && !items.error ? `상품 ${items.value.length}개` : ""}
        </p>
        <label className={styles.sort}>
          <span className={styles.srOnly}>정렬</span>
          <select
            value={query.sort ?? "popular"}
            onChange={(event) => {
              const sort = event.target.value;
              if (isStoreSort(sort)) {
                router.push(
                  storeHref(query, {
                    sort: sort === "popular" ? undefined : sort,
                  }),
                  { scroll: false },
                );
              }
            }}
            className={styles.select}
          >
            {Object.entries(STORE_SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Icon name="expand_more" size="sm" className={styles.selectIcon} />
        </label>
      </div>

      {!items.ready || items.error ? (
        <DataState
          loading={!items.ready}
          error={Boolean(items.error)}
          message={items.error}
          onRetry={items.retry}
          label="상품"
        />
      ) : items.value.length === 0 ? (
        filtered ? (
          <EmptyState
            icon="search_off"
            title="맞는 상품이 없어요"
            text="검색어나 필터를 바꿔 보세요."
            ctaHref="/store"
            ctaLabel="전체 상품 보기"
          />
        ) : (
          <EmptyState
            icon="storefront"
            title="진열된 상품이 없어요"
            text="선반에 제품부터 담아 보세요."
            ctaHref="/scan"
            ctaLabel="스캔으로 가기"
          />
        )
      ) : (
        <ul className={styles.grid}>
          {items.value.map((item) => (
            <StoreItemCard key={item.productId} item={item} />
          ))}
        </ul>
      )}
    </>
  );
}

function Chip({
  href,
  active,
  tone,
  children,
}: {
  href: ReturnType<typeof storeHref>;
  active: boolean;
  tone?: "category";
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`${styles.chip} ${tone === "category" ? styles.chipCategory : ""}`}
      aria-current={active ? "true" : undefined}
    >
      {children}
    </Link>
  );
}
