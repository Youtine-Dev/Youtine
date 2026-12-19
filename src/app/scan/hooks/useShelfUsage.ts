"use client";

/**
 * 선반 남은 양(추정) SWR 훅 + 쓰기. `src/lib/data.ts` 의 패턴을 따르되 이 화면 전용이라 여기 둔다.
 *
 * 남은 양은 **보조 정보**다 — 실패해도(예: 011 마이그레이션 전 DB 는 503) 선반은 그대로 보이고
 * 게이지만 빠진다. 그래서 `ready`/`<DataState>` 로 화면을 막지 않는다.
 */

import useSWR, { mutate } from "swr";

import {
  type ShelfUsage,
  fetchShelfUsage,
  refillShelfItem,
  updateShelfItem,
} from "@/api/shelf";
import { useProducts } from "@/lib/data";

const KEY = "/shelf/usage";
const NONE: ShelfUsage[] = [];

const isUsageKey = (key: unknown) =>
  typeof key === "string" && key.startsWith(KEY);

export function useShelfUsage() {
  /*
   * 키에 선반 구성(제품 id)을 붙인다 — 담기·빼기(`addProduct`·`removeProduct`)는 이 키를 모르는데,
   * 그대로면 방금 담은 제품의 게이지가 다음 포커스까지 안 뜬다. 구성이 바뀌면 키가 바뀌어 다시 받는다.
   * 선반을 아직 못 받았으면 부르지 않는다(받자마자 키가 바뀌어 두 번 부르게 된다).
   */
  const shelf = useProducts();
  const key =
    shelf.ready && !shelf.error
      ? `${KEY}?p=${shelf.value.map((item) => item.id).join(",")}`
      : null;
  const { data, error } = useSWR(key, fetchShelfUsage, {
    errorRetryCount: 3,
    // 키가 바뀌는 사이(담기 직후) 다른 카드의 게이지가 깜빡 사라지지 않게 이전 값을 들고 있는다.
    keepPreviousData: true,
  });
  return {
    usage: data ?? NONE,
    /*
     * 남은 양을 아는지(받았거나, 못 받는다고 판명됐는지). 게이지는 몰라도 그만이지만, 이벤트 '모두 담기'처럼
     * 모르는 채로 움직이면 틀리는 곳(가진 제품까지 담는다)이 이 값을 기다린다.
     */
    settled:
      data !== undefined || error !== undefined || (shelf.ready && shelf.error),
  };
}

/** 새 병으로 바꾸기(상점에서 다시 산 뒤) — 개봉일을 지금으로. 게이지를 다시 받는다. */
export async function startNewBottle(productId: string): Promise<void> {
  await refillShelfItem({ productId });
  await mutate(isUsageKey);
}

/** 용량·개봉일 저장 후 게이지를 다시 받는다(키에 선반 구성이 붙어 있어 접두사로 고른다). */
export async function saveShelfItem(
  input: Parameters<typeof updateShelfItem>[0],
): Promise<void> {
  await updateShelfItem(input);
  await mutate(isUsageKey);
}
