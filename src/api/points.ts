/**
 * 루틴 포인트(015). 1P = 1원. 규칙은 `src/lib/points/rules.ts`.
 */

import { api } from "./client";

export type PointEntry = {
  id: string;
  /** 양수 적립, 음수 사용 */
  delta: number;
  reason:
    "welcome" | "routine" | "streak" | "event" | "purchase" | "refund" | string;
  memo: string;
  createdAt: string;
};

export type PointSummary = {
  balance: number;
  /** 연속 일수(오늘 아직 안 했으면 어제까지) */
  streak: number;
  /** 오늘 루틴 적립 횟수(하루 3번까지) */
  awardedToday: number;
  history: PointEntry[];
};

/** 루틴 수행 저장 응답에 붙는 적립 결과 */
export type RunReward = {
  earned: number;
  bonus: number;
  multiplier: number;
  streak: number;
  balance: number;
};

export const fetchPoints = () => api.get<PointSummary>("/points");
