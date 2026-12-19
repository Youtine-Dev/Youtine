"use client";

/**
 * 내 바르는 약 SWR 훅 + 쓰기. `src/lib/data.ts` 패턴을 따르되 약 기능 전용이라 여기 둔다
 * ('내 고민'의 등록 카드와 루틴 수행 화면이 같이 쓴다).
 */

import useSWR, { mutate } from "swr";

import { ApiError } from "@/api/client";
import {
  createMedication,
  deleteMedication,
  fetchMedications,
  searchMedications,
  updateMedication,
  type Medication,
  type MedicationInput,
} from "@/api/meds";

const KEY = "/meds";
const NONE: Medication[] = [];

export function useMeds() {
  const {
    data,
    error,
    mutate: revalidate,
  } = useSWR(KEY, fetchMedications, {
    errorRetryCount: 3,
  });
  return {
    /** 성공 여부가 아니라 "기다릴 게 없다" — `error` 를 따로 본다(data.ts 와 같은 규칙). */
    ready: data !== undefined || error !== undefined,
    value: data ?? NONE,
    error: error !== undefined,
    retry: () => void revalidate(),
  };
}

/** 검색어가 없으면 부르지 않는다. 디바운스는 화면이 한다. */
export function useMedSearch(query: string | null) {
  const { data, error, isLoading } = useSWR(
    query ? `${KEY}/search?q=${encodeURIComponent(query)}` : null,
    () => searchMedications({ query: query ?? "" }),
    { revalidateOnFocus: false, errorRetryCount: 0 },
  );
  const failure: unknown = error;
  return { data, error: failure, loading: isLoading };
}

/** 검색을 쓸 수 있는지(인증키가 있는지) — 빈 검색어로 한 번 묻는다. 모르면 false(직접 입력만). */
export function useMedSearchAvailable() {
  const { data } = useSWR(
    `${KEY}/search`,
    () => searchMedications({ query: "" }),
    { revalidateOnFocus: false },
  );
  return data?.available ?? false;
}

export async function addMed(input: MedicationInput): Promise<void> {
  await createMedication(input);
  await mutate(KEY);
}

export async function saveMed(input: Medication): Promise<void> {
  await updateMedication(input);
  await mutate(KEY);
}

export async function removeMed(id: string): Promise<void> {
  await deleteMedication({ id });
  await mutate(KEY);
}

/** 서버가 준 사유(`{ message }`)만 꺼낸다. 없으면 null — 화면이 일반 문구를 쓴다. */
export function medErrorMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const body = error.body;
  return typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
    ? body.message
    : null;
}
