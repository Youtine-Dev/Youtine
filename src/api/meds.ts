/**
 * 바르는 약(외용 의약품) — 서버 `/api/meds` 를 부른다(계획서 2026-11-18-store-meds-notify P4, 요청 11).
 *
 * ⛔ 표시 범위는 **이름·성분·의사 지침**뿐이다(사용자 결정 2026-11-18). 효능·효과·용법 문구를
 * 담는 필드를 여기 추가하지 말 것 — 약사법 제68조⑥(전문약 광고 금지)·식약처 정보제공 가이드라인.
 */

import { api } from "./client";

/** 루틴 어디에 끼울지 — 사용자가 고른다(바르는 순서를 앱이 정하지 않는다, 결정 Q7). */
export const MED_POSITIONS = [
  "after_cleanse",
  "before_moisturize",
  "last",
] as const;
export type MedPosition = (typeof MED_POSITIONS)[number];

export const RX_OTC = ["rx", "otc", "unknown"] as const;
export type RxOtc = (typeof RX_OTC)[number];

/** 컬럼(`013_medications.sql`)과 맞춘 상한. 화면 maxLength 와 서버 검증이 같이 쓴다. */
export const MED_LIMITS = {
  /** `condition_name` VARCHAR(40) */
  condition: 40,
  /** `drug_name` VARCHAR(120) */
  drugName: 120,
  /** `instructions` TEXT — 화면 상한 */
  instructions: 500,
  /** `item_seq` VARCHAR(20) */
  itemSeq: 20,
  ingredients: 20,
  ingredientLength: 100,
  /** 한 사람이 등록할 약 수. 수행 화면 단계가 끝없이 늘지 않게. */
  perUser: 20,
} as const;

/** `GET /api/meds` 의 한 줄. */
export type Medication = {
  id: string;
  /** 사용자가 고르거나 적은 피부 질환. 없을 수 있다. */
  conditionName: string | null;
  drugName: string;
  rxOtc: RxOtc;
  /** 식약처 품목기준코드 — 검색으로 고른 경우만. */
  itemSeq: string | null;
  /** 검색으로 고른 경우의 주성분 이름. 직접 입력이면 []. */
  ingredients: string[];
  useAm: boolean;
  usePm: boolean;
  position: MedPosition;
  /** 의사·약사 지침 — 사용자가 적은 글 그대로. */
  instructions: string | null;
  /** YYYY-MM-DD(포함). null = 제한 없음. */
  startDate: string | null;
  endDate: string | null;
  active: boolean;
};

export type MedicationInput = Omit<Medication, "id">;

/** 식약처 검색 결과 한 줄 — 품목명·업체·전문/일반·품목기준코드·주성분 이름만. */
export type MedSearchItem = {
  itemSeq: string;
  itemName: string;
  company: string;
  rxOtc: RxOtc;
  ingredients: string[];
};

/** 키가 없으면 `available: false` — 화면은 검색칸을 숨기고 직접 입력만 보인다. */
export type MedSearchResult = { available: boolean; items: MedSearchItem[] };

export const fetchMedications = () => api.get<Medication[]>("/meds");

export const createMedication = (input: MedicationInput) =>
  api.post<{ id: string }>("/meds", input);

export const updateMedication = (input: Medication) =>
  api.patch<{ ok: true }>("/meds", input);

export const deleteMedication = ({ id }: { id: string }) =>
  api.delete<{ ok: true }>("/meds", { query: { id } });

export const searchMedications = ({ query }: { query: string }) =>
  api.get<MedSearchResult>("/meds/search", { query: { q: query } });
