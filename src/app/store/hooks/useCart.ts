"use client";

import { useMemo } from "react";

import { save } from "@/lib/storage/local";
import { useStored } from "@/lib/storage/useStored";
import { addLine, readCart, removeLines, setLineQty } from "@/lib/store/cart";

/** localStorage 키(`al:v1:` 접두사는 local.ts 가 붙인다). 장바구니는 기기별 임시 상태다. */
const CART_KEY = "store-cart";
const EMPTY: unknown = [];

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
    add(productId: string, qty: number): "ok" | "full" | "failed" {
      const next = addLine(lines, productId, qty);
      if (!next) return "full";
      return save(CART_KEY, next) ? "ok" : "failed";
    },
    setQty(productId: string, qty: number): boolean {
      return save(CART_KEY, setLineQty(lines, productId, qty));
    },
    remove(productIds: readonly string[]): boolean {
      return save(CART_KEY, removeLines(lines, productIds));
    },
  };
}
