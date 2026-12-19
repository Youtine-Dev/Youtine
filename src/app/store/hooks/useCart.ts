"use client";

import { useMemo } from "react";

import { load, save } from "@/lib/storage/local";
import { useStored } from "@/lib/storage/useStored";
import {
  addLine,
  readCart,
  removeLines,
  setLineQty,
  withoutEvents,
} from "@/lib/store/cart";

/** localStorage 키(`al:v1:` 접두사는 local.ts 가 붙인다). 장바구니는 기기별 임시 상태다. */
const CART_KEY = "store-cart";
const EMPTY: unknown = [];

/**
 * 쓰기는 렌더 때의 `lines` 가 아니라 저장소의 지금 값에서 계산한다. 한 핸들러에서 여러 번 쓰면
 * (이벤트 '모두 담기') 매번 같은 옛 값에서 출발해 앞 저장을 덮어써 마지막 상품만 남았다(검토 확정).
 */
const current = () => readCart(load<unknown>(CART_KEY, EMPTY));

/**
 * 장바구니 — 저장소가 단일 출처다(state 로 미러링하지 않는다 — useStored 참조).
 * 저장된 값은 `readCart` 로 매번 다시 좁힌다(다른 버전의 코드가 쓴 값일 수 있다).
 *
 * 쓰기 함수는 성공 여부를 돌려준다 — false 면 저장 실패(용량·사파리 프라이빗)라 화면이 알린다.
 */
export function useCart() {
  const stored = useStored<unknown>(CART_KEY, EMPTY);
  const lines = useMemo(() => readCart(stored.value), [stored.value]);

  return {
    ready: stored.ready,
    lines,
    /** 담긴 수량 합 — 헤더 배지용 */
    count: lines.reduce((sum, line) => sum + line.qty, 0),
    /** `"full"` 은 품목 상한(20)에 걸린 경우 */
    /** `event`: 이벤트 플레이리스트에서 할인가로 담을 때 그 공유 코드(015) */
    add(
      productId: string,
      qty: number,
      event?: string,
    ): "ok" | "full" | "failed" {
      const next = addLine(current(), productId, qty, event);
      if (!next) return "full";
      return save(CART_KEY, next) ? "ok" : "failed";
    },
    setQty(productId: string, qty: number): boolean {
      return save(CART_KEY, setLineQty(current(), productId, qty));
    },
    remove(productIds: readonly string[]): boolean {
      return save(CART_KEY, removeLines(current(), productIds));
    },
    /** 서버가 끝났다고 한 이벤트(409 `ended`)의 코드를 뗀다. 그대로 두면 다시 결제해도 같은 409 다. */
    dropEvents(productIds: readonly string[]): boolean {
      return save(CART_KEY, withoutEvents(current(), productIds));
    },
  };
}
