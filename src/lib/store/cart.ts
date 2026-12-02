/**
 * 장바구니·가격 표기 — 순수 함수. 화면과 서버(`order.ts`)가 같은 상한을 쓴다.
 *
 * 장바구니는 **기기별 임시 상태**라 서버가 아니라 localStorage(`store-cart`)에 둔다.
 * 담는 것은 `{ productId, qty }` 뿐이다 — 이름·가격을 같이 넣으면 가격이 바뀐 뒤에도 옛 값이
 * 남는다. 화면은 id 로 지금 가격을 다시 받아 그리고, 결제 금액은 서버가 또 다시 계산한다.
 */

/** 한 품목 최대 수량. 서버 검증과 DB CHECK(010_store)도 같은 값이다. */
export const MAX_QTY = 10;
/** 한 주문(=장바구니)의 최대 품목 수. */
export const MAX_LINES = 20;

export type CartLine = { productId: string; qty: number };

/** UUID 는 36자. 넘치는 id 는 어차피 존재할 수 없다. */
const MAX_ID_LENGTH = 36;

const won = new Intl.NumberFormat("ko-KR", {
  style: "currency",
  currency: "KRW",
});

/** 원 단위 정수 → "₩12,900". */
export function formatWon(amount: number): string {
  return won.format(amount);
}

/** 수량을 1~MAX_QTY 정수로. 숫자가 아니면 1 — 0개짜리 줄이 장바구니에 남지 않게. */
export function clampQty(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 1;
  return Math.min(MAX_QTY, Math.max(1, Math.trunc(value)));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * localStorage 에서 읽은 값 → 장바구니. 깨진 항목은 버리고, 같은 상품은 합치고, 상한을 지킨다.
 * 저장소 값은 다른 버전의 코드나 사람이 만졌을 수 있어 그대로 믿지 않는다.
 */
export function readCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  let cart: CartLine[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const { productId, qty }: Record<string, unknown> = { ...item };
    // 상품 id 는 UUID — 손상된 값(예: ",")이 남으면 가격 조회가 400 이 되고 그 줄을 뺄 화면도 안 그려졌다.
    if (
      typeof productId !== "string" ||
      productId.length > MAX_ID_LENGTH ||
      !UUID.test(productId)
    )
      continue;
    cart = addLine(cart, productId, clampQty(qty)) ?? cart;
  }
  return cart;
}

/**
 * 담기. 이미 있으면 수량을 더한다(상한에서 멈춘다).
 * 새 상품인데 품목이 가득이면 `null` — 화면이 "장바구니가 가득 찼어요"를 알린다.
 */
export function addLine(
  cart: readonly CartLine[],
  productId: string,
  qty: number,
): CartLine[] | null {
  if (cart.some((line) => line.productId === productId)) {
    return cart.map((line) =>
      line.productId === productId
        ? { productId, qty: clampQty(line.qty + qty) }
        : line,
    );
  }
  if (cart.length >= MAX_LINES) return null;
  return [...cart, { productId, qty: clampQty(qty) }];
}

export function setLineQty(
  cart: readonly CartLine[],
  productId: string,
  qty: number,
): CartLine[] {
  return cart.map((line) =>
    line.productId === productId ? { productId, qty: clampQty(qty) } : line,
  );
}

export function removeLines(
  cart: readonly CartLine[],
  productIds: readonly string[],
): CartLine[] {
  return cart.filter((line) => !productIds.includes(line.productId));
}

export type PriceInfo = { price: number; listPrice: number | null };

/**
 * 합계. `prices` 에 없는 상품(진열에서 내려감)은 합계에서 빼고 `missing` 으로 알린다 —
 * 서버는 그런 주문을 400 으로 거절하므로 화면이 먼저 빼 달라고 해야 한다.
 */
export function cartSummary(
  cart: readonly CartLine[],
  prices: ReadonlyMap<string, PriceInfo>,
): {
  count: number;
  total: number;
  listTotal: number;
  saved: number;
  missing: string[];
} {
  let count = 0;
  let total = 0;
  let listTotal = 0;
  const missing: string[] = [];
  for (const line of cart) {
    const info = prices.get(line.productId);
    if (!info) {
      missing.push(line.productId);
      continue;
    }
    count += line.qty;
    total += info.price * line.qty;
    // 정가가 판매가보다 작게 들어온 행은 할인이 아니다 — 절약액이 음수가 되지 않게.
    listTotal += Math.max(info.listPrice ?? 0, info.price) * line.qty;
  }
  return { count, total, listTotal, saved: listTotal - total, missing };
}

/** 사람이 읽는 주문번호. UUID 전체는 길어서 앞 8자리만 — 내 주문 안에서 겹칠 일은 사실상 없다. */
export function orderNumber(orderId: string): string {
  return `YT-${orderId.slice(0, 8).toUpperCase()}`;
}
