/**
 * 둘러보기 큐레이션(015). 이벤트 플레이리스트 · 크리에이터 루틴 · 에디터 추천.
 * 시연 데이터의 크리에이터·제휴처는 가상이다(db/seeds/004_discover_demo.sql).
 */

import type { RoutineTime } from "@/types/skincare";

import { api } from "./client";

/** 이벤트 플레이리스트에 든 상점 상품. 가격은 서버가 계산한 값이다(결제 때 다시 계산한다). */
export type EventProduct = {
  productId: string;
  name: string;
  brand: string;
  price: number;
  eventPrice: number;
};

export type PlaylistEvent = {
  headline: string;
  partner: string | null;
  discountPct: number | null;
  pointMultiplier: number;
  endsAt: string | null;
  products: EventProduct[];
};

export type DiscoverItem = {
  code: string;
  name: string;
  creatorName: string | null;
  creatorRole: string | null;
  time: RoutineTime;
  summary: string;
  stepCount: number;
  /** 단계 시간 합(분, 올림). 시간이 없으면 null */
  minutes: number | null;
  /** 담은 사람 수 */
  copies: number;
  concern: string | null;
  event: PlaylistEvent | null;
};

export type DiscoverFeed = {
  events: DiscoverItem[];
  creators: DiscoverItem[];
  picks: DiscoverItem[];
};

export const fetchDiscover = () => api.get<DiscoverFeed>("/discover");
