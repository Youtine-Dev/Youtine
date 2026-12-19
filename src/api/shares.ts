/**
 * 루틴 공유 API(014): 공유 코드·링크로 루틴을 보내고 '따라 하는 루틴'으로 담는다.
 * 설계: docs/plans/2026-12-02-routine-playlist-share (Part B).
 */

import type { RoutineStep, RoutineTime } from "@/types/skincare";

import { api } from "./client";

/** 공유 스냅샷의 단계: 루틴 단계에서 id 만 뺀 모양(받는 쪽이 새 id 로 저장한다) */
export type SharedStep = Omit<RoutineStep, "id">;

/** 공개 조회 응답: 공유한 사람의 계정 정보(user_id·원본 루틴 id)는 싣지 않는다. */
export type SharedRoutine = {
  code: string;
  /** 공유할 때 적은 이름. 안 적었으면 null */
  creatorName: string | null;
  name: string;
  time: RoutineTime;
  summary: string;
  steps: SharedStep[];
  /** 담은 사람 수 */
  copies: number;
  /** 관리자가 지정한 인플루언서 공유 */
  featured: boolean;
  /** 지금 보는 사람이 공유한 것인가(철회·갱신 권한) */
  mine: boolean;
  /** 지금 보는 사람이 이미 담았으면 그 루틴 id */
  savedRoutineId: string | null;
  /** 단계 제품 이름 → 상점 상품 id(상점에서 파는 것만) */
  storeLinks: Record<string, string>;
};

/** 같은 루틴을 다시 공유하면 같은 코드의 스냅샷을 지금 내용으로 갱신한다. */
export const createShare = (input: {
  routineId: string;
  creatorName?: string;
}) => api.post<{ code: string }>("/shares", input);

export const fetchShare = (input: { code: string }) =>
  api.get<SharedRoutine>(`/shares/${encodeURIComponent(input.code)}`);

export const revokeShare = (input: { code: string }) =>
  api.delete<{ ok: true }>(`/shares/${encodeURIComponent(input.code)}`);

/** 내 '따라 하는 루틴'에 담는다. 이미 담았으면 지금 스냅샷으로 바꾼다. */
export const importShare = (input: { code: string }) =>
  api.post<{ routineId: string }>(
    `/shares/${encodeURIComponent(input.code)}/import`,
  );
