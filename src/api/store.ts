/**
 * 인앱 상점 — 서버 `/api/store/*` 를 부른다. 이 계층은 호출만 한다(변환은 화면이).
 *
 * 가격은 전부 **원 단위 정수**이고 상점이 정한 시연 가격이다(결정 Q2). 결제는 모의다(Q1).
 */

import type { StoreCategoryKey, StoreSort } from "@/lib/store/catalog";

import { api } from "./client";

/** 진열 목록의 상품 한 칸. 성분은 오지 않는다(상세에서 받는다). */
export type StoreItem = {
  /** = `products.id`. 선반 제품 id 와 같아 재구매 딥링크(`/store/<productId>`)가 그대로 쓴다. */
  productId: string;
  name: string;
  /** 제조사 = 브랜드. 미상이면 빈 문자열 */
  brand: string;
  /** 카탈로그 원문 카테고리(자유 문자열) */
  category: string;
  /** 상점 필터 묶음 */
  categoryKey: StoreCategoryKey;
  /** 공유 이미지(data URL). 없을 수 있다 */
  image?: string;
  price: number;
  /** 정가. 있으면 할인 표시 */
  listPrice: number | null;
  /** "150ml" 같은 표기. 모르면 null */
  capacity: string | null;
  /** 카탈로그에 들어온 지 14일 이내 */
  isNew: boolean;
};

/** '내 고민 성분' 추천 한 칸: 상점 카드 칸 + 든 성분(라벨 표기). 고민 이름·효능은 싣지 않는다(화장품법 제13조). */
export type RecommendedItem = StoreItem & {
  /** 고른 고민과 관련해 알려진 성분 중 이 상품에 든 것: 가중치 높은 순 */
  matched: string[];
  /** 내 피부 타입 주의 성분 중 이 상품에 든 것 */
  cautions: string[];
};

export type StoreRecommendations = {
  /** '내 고민'에서 고민을 하나라도 골랐는가: false 면 고르라는 안내를 그린다 */
  hasConcerns: boolean;
  items: RecommendedItem[];
};

export type StoreItemDetail = StoreItem & {
  /** 빈 배열이 정상일 수 있다("아직 성분을 못 찾은 제품") */
  ingredients: string[];
  /** 지연 생성이라 아직 없으면 null */
  warnings: string[] | null;
};

export type StoreBrand = { brand: string; count: number };

export type StoreOrderItem = {
  productId: string;
  qty: number;
  /** 주문 시점 단가 */
  unitPrice: number;
  /** 주문 시점 이름·브랜드 스냅샷 */
  name: string;
  brand: string;
  /** 지금 카탈로그의 이미지·카테고리(상품이 지워졌으면 없음) — '선반에 담기'가 카테고리를 쓴다 */
  image?: string;
  category: string | null;
};

export type StoreOrder = {
  id: string;
  status: "paid";
  /** 상품 합계(이벤트 할인 반영). 실제로 낸 돈은 total - pointsUsed */
  total: number;
  /** 결제에 쓴 포인트(1P = 1원, 015) */
  pointsUsed: number;
  /** ISO 8601 */
  createdAt: string;
  items: StoreOrderItem[];
};

export const fetchStoreItems = (input: {
  q?: string;
  brand?: string;
  category?: StoreCategoryKey;
  sort?: StoreSort;
}) => api.get<StoreItem[]>("/store/items", { query: input });

/** 장바구니처럼 고른 상품만. 판매 중이 아닌 id 는 응답에서 빠진다. */
export const fetchStoreItemsByIds = (input: { ids: readonly string[] }) =>
  api.get<StoreItem[]>("/store/items", {
    query: { ids: input.ids.join(",") },
  });

export const fetchStoreRecommendations = () =>
  api.get<StoreRecommendations>("/store/recommendations");

export const fetchStoreItem = (input: { productId: string }) =>
  api.get<StoreItemDetail>(
    `/store/items/${encodeURIComponent(input.productId)}`,
  );

export const fetchStoreBrands = () => api.get<StoreBrand[]>("/store/brands");

/** 가격은 보내지 않는다 — 서버가 DB 가격으로 다시 계산한다. */
export const createStoreOrder = (input: {
  /** event: 이벤트 플레이리스트에서 할인가로 담은 줄의 공유 코드 */
  items: { productId: string; qty: number; event?: string }[];
  /** 쓸 포인트. 잔액·주문 금액을 넘으면 서버가 400 */
  points?: number;
}) => api.post<StoreOrder>("/store/orders", input);

export const fetchStoreOrders = () => api.get<StoreOrder[]>("/store/orders");
