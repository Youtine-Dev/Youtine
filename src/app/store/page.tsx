import type { Metadata } from "next";

import { TopAppBar } from "@/components/TopAppBar/TopAppBar";
import {
  isStoreCategoryKey,
  isStoreSort,
  type CatalogQuery,
} from "@/lib/store/catalog";

import { StoreBrowser } from "./components/StoreBrowser";
import { StoreHeaderActions } from "./components/StoreHeaderActions";
import { StoreTop } from "./components/StoreTop";
import styles from "./store.module.css";

export const metadata: Metadata = {
  title: "상점",
};

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * 인앱 상점 — 바텀탭 '상점'의 도착지(요청 5). 결제는 모의다(결정 Q1). 의약품은 팔지 않는다(Q8).
 *
 * 검색 파라미터는 서버에서 읽어 prop 으로 내린다 — `useSearchParams` 를 쓰면 페이지 전체가
 * Suspense 경계를 요구한다(routine/new 와 같은 이유). 모르는 값은 버린다 — API 가 400 을 낸다.
 */
export default async function StorePage({ searchParams }: PageProps<"/store">) {
  const params = await searchParams;
  const category = one(params.category);
  const sort = one(params.sort);
  const query: CatalogQuery = {
    q: one(params.q).slice(0, 100) || undefined,
    brand: one(params.brand).slice(0, 120) || undefined,
    category: isStoreCategoryKey(category) ? category : undefined,
    sort: isStoreSort(sort) ? sort : undefined,
  };

  return (
    <>
      {/* 주문 내역·장바구니는 상단바에 — 목록 위에 따로 한 줄을 쓰지 않는다(2026-11-18 요청) */}
      <TopAppBar title="상점" actions={<StoreHeaderActions />} />
      <main id="main" className={styles.main} tabIndex={-1}>
        {/* 검색·필터가 없을 때만: 내 포인트 + 이벤트 특가(2026-12-19, 계획서 D3·D6) */}
        {!query.q && !query.brand && !query.category && <StoreTop />}
        <StoreBrowser query={query} />
      </main>
    </>
  );
}
