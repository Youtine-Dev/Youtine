/**
 * 피부 프로필(루틴 생성 입력). 서버 `/api/profile` 을 부른다.
 *
 * 여러 루틴이 같은 입력에서 나오므로 루틴마다 중복 저장하지 않고 따로 둔다.
 */

import type { SkinProfile } from "@/types/skincare";

import { api } from "./client";

/** 아직 한 번도 저장하지 않았으면 `null` 이다 — 404 가 아니라 정상 응답이다. */
export const fetchSkinProfile = () => api.get<SkinProfile | null>("/profile");

/** 고민·가용 시간(PUT). 피부 타입·고민 선택은 건드리지 않는다. */
export const saveSkinProfile = (
  input: Pick<SkinProfile, "wonder" | "usableTime">,
) => api.put<{ ok: boolean }>("/profile", input);

/** 피부 타입·고민 선택(PATCH) — 둘을 함께 덮는다. 고민 문장·가용 시간은 건드리지 않는다. */
export const saveSkinTraits = (
  input: Pick<SkinProfile, "skinType" | "skinConcerns">,
) => api.patch<{ ok: boolean }>("/profile", input);
