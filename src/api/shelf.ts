/**
 * 선반 제품의 남은 양·용량·개봉일·재구매. 서버 `/api/shelf/*` 를 부른다.
 *
 * 남은 양은 **루틴 수행 기록으로 추정한 값**이다(계산: `src/lib/capacity.ts`·`src/lib/refill.ts`).
 * 화면은 "약"을 붙이고 추정이라는 걸 밝힌다.
 */

import { api } from "./client";

/** `GET /api/shelf/usage` 의 한 줄 — 내 선반 제품 하나. */
export type ShelfUsage = {
  /** `products.id` — 선반 목록(`GET /api/products`)의 `id` 와 같다. */
  productId: string;
  /** 계산에 쓴 용량(ml·g). 사용자가 안 적었으면 카테고리 기본값이다(`capacityKnown`). */
  capacityMl: number;
  /** 사용자가 직접 적은 용량인가. false 면 기본값 추정 — 화면이 "기본값"이라고 밝힌다. */
  capacityKnown: boolean;
  /** 이 병을 연 시각(ISO). 사용자가 안 적었으면 선반에 담은 시각이다. */
  openedAt: string;
  /** 개봉 뒤 이 제품을 쓴 루틴 단계 수행 횟수. */
  uses: number;
  remainingMl: number;
  /** 0–1. */
  ratio: number;
  /** 최근 사용 속도로 본 남은 일수. 최근 기록이 없으면 `null`(속도를 모른다). */
  daysLeft: number | null;
  /** 남은 양 15% 이하 또는 7일 이내. */
  needsRefill: boolean;
  /** 상점에서 파는 제품인가 — '재구매하기' 링크는 이때만 보인다(없는 상품 상세로 보내지 않게). */
  inStore: boolean;
};

export const fetchShelfUsage = () => api.get<ShelfUsage[]>("/shelf/usage");

/**
 * 용량·개봉일 직접 고치기. 안 보낸 칸은 그대로, `null` 은 "모름"으로 되돌린다
 * (용량 → 카테고리 기본값, 개봉일 → 담은 날).
 */
export const updateShelfItem = (input: {
  productId: string;
  capacityMl?: number | null;
  /** ISO 문자열 */
  openedAt?: string | null;
}) => api.patch<{ ok: true }>("/shelf/item", input);

/**
 * 새 병으로 바꾸기(재구매 후) — 개봉일을 지금으로, 용량을 주면 그 값으로 갱신한다.
 * 옛 수행 기록은 개봉일 이전이 되어 자연히 남은 양에서 빠진다(기록은 지우지 않는다).
 */
export const refillShelfItem = (input: {
  productId: string;
  capacityMl?: number;
}) => api.post<{ ok: true }>("/shelf/refill", input);
