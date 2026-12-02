"use client";

import useSWR from "swr";

import { ApiError } from "@/api/client";

import {
  fetchStoreBrands,
  fetchStoreItem,
  fetchStoreItems,
  fetchStoreItemsByIds,
  fetchStoreOrders,
  type StoreBrand,
  type StoreItem,
  type StoreItemDetail,
  type StoreOrder,
} from "@/api/store";
import { toMessage } from "@/app/scan/hooks/useProductRegister";
import type { CatalogQuery } from "@/lib/store/catalog";

/**
 * 상점 데이터 훅 — SWR 키는 API 경로 그대로다(`src/lib/data.ts` 와 같은 관례).
 * `data.ts` 의 `useResource` 는 export 되지 않아 같은 모양(ready·value·error·retry)을 여기서 맞춘다.
 */
export const ORDERS_KEY = "/store/orders";

type Resource<T> = {
  ready: boolean;
  value: T;
  /** 실패 사유(서버 `{ message }` 우선). 성공이면 null */
  error: string | null;
  /** 404 — 없는(판매하지 않는) 상품. 오류가 아니라 빈 상태로 그린다(다시 시도해도 같다). */
  notFound: boolean;
  retry: () => void;
};

function useResource<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  fallback: T,
  label: string,
): Resource<T> {
  const { data, error, mutate } = useSWR<T>(key, fetcher, {
    revalidateOnFocus: false,
    // 필터를 바꾸거나 장바구니에서 하나 빼서 키가 바뀌어도 새 응답 전까지 앞 화면을 유지한다(로딩 깜빡임 방지).
    keepPreviousData: true,
  });
  return {
    ready: key === null || data !== undefined || error !== undefined,
    value: data ?? fallback,
    error: error === undefined ? null : toMessage(error, `${label} 실패`),
    notFound: error instanceof ApiError && error.status === 404,
    retry: () => void mutate(),
  };
}

const NO_ITEMS: StoreItem[] = [];
const NO_BRANDS: StoreBrand[] = [];
const NO_ORDERS: StoreOrder[] = [];

export function useStoreItems(query: CatalogQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string" && value) params.set(key, value);
  }
  return useResource(
    `/store/items?${params.toString()}`,
    () => fetchStoreItems(query),
    NO_ITEMS,
    "상품 목록",
  );
}

/** 장바구니·결제 — 고른 상품의 **지금** 가격. 빈 목록이면 호출하지 않는다. */
export function useStoreItemsByIds(ids: readonly string[]) {
  const key = ids.length > 0 ? `/store/items?ids=${ids.join(",")}` : null;
  return useResource(
    key,
    () => fetchStoreItemsByIds({ ids }),
    NO_ITEMS,
    "가격",
  );
}

export const useStoreItem = (productId: string) =>
  useResource<StoreItemDetail | null>(
    `/store/items/${productId}`,
    () => fetchStoreItem({ productId }),
    null,
    "상품 정보",
  );

export const useStoreBrands = () =>
  useResource("/store/brands", fetchStoreBrands, NO_BRANDS, "브랜드");

export const useStoreOrders = () =>
  useResource(ORDERS_KEY, fetchStoreOrders, NO_ORDERS, "주문 내역");
