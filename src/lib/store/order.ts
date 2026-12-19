/**
 * 주문 검증·가격 재계산 — 순수 함수(`POST /api/store/orders` 가 쓴다).
 *
 * ⛔ **결제 금액은 서버가 DB 가격으로 다시 계산한다.** 본문에는 `{ productId, qty }` 만 받는다 —
 *    클라이언트가 가격·합계를 보내도 읽지 않는다. 모의 결제라도 "보낸 값대로 저장"을 열어 두면
 *    실결제를 붙이는 날 그대로 구멍이 된다.
 */

import { intInRange, text } from "@/lib/db/input";
import { normalizeShareCode } from "@/lib/share/code";

import { eventKey, MAX_LINES, MAX_QTY, type CartLine } from "./cart";

/** 본문 `{ items: [{ productId, qty }] }` 를 좁힌다. 실패하면 사용자에게 보일 한글 사유. */
export function narrowOrderLines(
  body: Record<string, unknown>,
): CartLine[] | string {
  const items = body.items;
  if (!Array.isArray(items) || items.length === 0) {
    return "주문할 상품이 없습니다.";
  }
  if (items.length > MAX_LINES) {
    return `한 번에 ${MAX_LINES}개 상품까지 주문할 수 있습니다.`;
  }

  const lines: CartLine[] = [];
  for (const [index, raw] of items.entries()) {
    const nth = `${index + 1}번째 상품`;
    if (typeof raw !== "object" || raw === null)
      return `${nth}이 객체가 아닙니다.`;
    const item: Record<string, unknown> = { ...raw };

    const productId = text(item.productId, 36);
    if (!productId) return `${nth}의 productId 가 올바르지 않습니다.`;
    // 조용히 1·10 으로 바꾸지 않는다 — 사용자가 고른 수량과 다른 주문이 저장된다.
    // 소수도 거부한다 — 공용 intInRange 는 잘라 버린다(2.9 → 2 로 조용히 저장됐다).
    const qty = Number.isInteger(item.qty)
      ? intInRange(item.qty, 1, MAX_QTY)
      : null;
    if (qty === null) return `${nth}의 수량은 1~${MAX_QTY}개여야 합니다.`;
    // 합치지 않고 거부한다 — 합치면 품목당 상한(10개)을 둘로 나눠 넘길 수 있다.
    if (lines.some((line) => line.productId === productId)) {
      return `${nth}이 앞 상품과 겹칩니다.`;
    }
    // 이벤트 할인으로 담은 줄(015). 코드 모양이 틀리면 거부한다(조용히 정가로 바꾸면 고른 가격과 다르다).
    let event: string | undefined;
    if (item.event !== undefined && item.event !== null) {
      const code =
        typeof item.event === "string" ? normalizeShareCode(item.event) : null;
      if (!code) return `${nth}의 이벤트 코드가 올바르지 않습니다.`;
      event = code;
    }
    lines.push(event ? { productId, qty, event } : { productId, qty });
  }
  return lines;
}

/** DB 에서 읽은 **판매 중인** 상품 한 줄. */
export type SellableRow = {
  productId: string;
  price: number;
  name: string;
  brand: string;
};

/**
 * 주문 줄 × DB 가격 → 품목·합계. 판매 중이 아니거나 없는 상품이 하나라도 있으면 `missing` —
 * 그 줄만 빼고 결제하면 사용자가 고른 것과 다른 주문이 된다.
 */
export function priceOrder<T extends SellableRow>(
  lines: readonly CartLine[],
  sellable: readonly T[],
  /** 이벤트 가격표(`eventKey(code, productId)` → 할인가). 이벤트 줄인데 여기 없으면 `ended`. */
  eventPrices: ReadonlyMap<string, number> = new Map(),
):
  | { items: (T & { qty: number; event?: string })[]; total: number }
  | { missing: string[] }
  | { ended: string[] } {
  const byId = new Map(sellable.map((row) => [row.productId, row]));
  const missing = lines
    .filter((line) => !byId.has(line.productId))
    .map((line) => line.productId);
  if (missing.length > 0) return { missing };

  const ended = lines
    .filter(
      (line) =>
        line.event !== undefined &&
        !eventPrices.has(eventKey(line.event, line.productId)),
    )
    .map((line) => line.productId);
  if (ended.length > 0) return { ended };

  const items = lines.flatMap((line) => {
    const row = byId.get(line.productId);
    if (!row) return [];
    const special = line.event
      ? eventPrices.get(eventKey(line.event, line.productId))
      : undefined;
    return [
      special !== undefined && special < row.price
        ? { ...row, price: special, qty: line.qty, event: line.event }
        : { ...row, qty: line.qty },
    ];
  });
  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  return { items, total };
}
