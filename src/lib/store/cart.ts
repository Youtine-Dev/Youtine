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

/**
 * 장바구니 한 줄. `event` 는 이벤트 플레이리스트에서 할인가로 담았을 때의 공유 코드(015).
 * 가격은 저장하지 않는다(결제 때 서버가 이벤트가 열려 있는지 확인하고 다시 계산한다).
 */
export type CartLine = { productId: string; qty: number; event?: string };

/** 공유 코드 모양(Crockford 8자). 손상된 값이 남아 결제가 400 이 되지 않게 읽을 때 거른다. */
const EVENT_CODE = /^[0-9A-HJKMNP-TV-Z]{8}$/;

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
    const { productId, qty, event }: Record<string, unknown> = { ...item };
    // 상품 id 는 UUID — 손상된 값(예: ",")이 남으면 가격 조회가 400 이 되고 그 줄을 뺄 화면도 안 그려졌다.
    if (
      typeof productId !== "string" ||
      productId.length > MAX_ID_LENGTH ||
      !UUID.test(productId)
    )
      continue;
    cart =
      addLine(
        cart,
        productId,
        clampQty(qty),
        typeof event === "string" && EVENT_CODE.test(event) ? event : undefined,
      ) ?? cart;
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
  event?: string,
): CartLine[] | null {
  if (cart.some((line) => line.productId === productId)) {
    // 이벤트로 다시 담으면 그 줄이 이벤트가로 바뀐다. 이벤트 없이 담으면 원래 이벤트를 지킨다.
    return cart.map((line) =>
      line.productId === productId
        ? withEvent(
            { productId, qty: clampQty(line.qty + qty) },
            event ?? line.event,
          )
        : line,
    );
  }
  if (cart.length >= MAX_LINES) return null;
  return [...cart, withEvent({ productId, qty: clampQty(qty) }, event)];
}

function withEvent(line: CartLine, event: string | undefined): CartLine {
  return event ? { ...line, event } : line;
}

export function setLineQty(
  cart: readonly CartLine[],
  productId: string,
  qty: number,
): CartLine[] {
  return cart.map((line) =>
    line.productId === productId ? { ...line, qty: clampQty(qty) } : line,
  );
}

export function removeLines(
  cart: readonly CartLine[],
  productIds: readonly string[],
): CartLine[] {
  return cart.filter((line) => !productIds.includes(line.productId));
}

/** 고른 줄의 이벤트 코드를 뗀다. 서버가 끝났다고 알린 이벤트(409 `ended`)를 다음 결제에 다시 싣지 않게. */
export function withoutEvents(
  cart: readonly CartLine[],
  productIds: readonly string[],
): CartLine[] {
  return cart.map((line) =>
    productIds.includes(line.productId)
      ? { productId: line.productId, qty: line.qty }
      : line,
  );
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

/** 이벤트 가격표의 키: 공유 코드 + 상품 id(같은 상품이 이벤트마다 값이 다를 수 있다). */
export const eventKey = (code: string, productId: string) =>
  `${code}:${productId}`;

/**
 * 줄마다 실제로 낼 가격. 이벤트로 담은 줄이 지금도 이벤트 가격표에 있으면 이벤트가(정가 표시는
 * 원래 판매가와 정가 중 큰 값), 이벤트가 끝났거나 목록에서 빠졌으면 원래 판매가로 돌아가고
 * `eventEnded` 에 남긴다(화면이 "이벤트가 끝나 원래 가격이에요"라고 알린다).
 * 가격표는 다 받은 뒤에 넘긴다. 받기 전이나 실패한 빈 표면 모든 이벤트 줄이 끝난 것으로 나온다.
 * 결제 금액은 서버가 다시 계산한다(클라이언트 값을 믿지 않는다). 서버는 끝난 이벤트 코드를 409 로
 * 거절하므로 결제 요청은 `orderItems` 로 만든다.
 */
export function linePrices<T extends PriceInfo>(
  cart: readonly CartLine[],
  base: ReadonlyMap<string, T>,
  eventPrices: ReadonlyMap<string, number>,
): {
  prices: Map<string, PriceInfo & { event?: string }>;
  eventEnded: string[];
} {
  const prices = new Map<string, PriceInfo & { event?: string }>();
  const eventEnded: string[] = [];
  for (const line of cart) {
    const info = base.get(line.productId);
    if (!info) continue;
    const special = line.event
      ? eventPrices.get(eventKey(line.event, line.productId))
      : undefined;
    if (line.event && special === undefined) eventEnded.push(line.productId);
    prices.set(
      line.productId,
      special !== undefined && special < info.price
        ? {
            price: special,
            listPrice: Math.max(info.listPrice ?? 0, info.price),
            event: line.event,
          }
        : { price: info.price, listPrice: info.listPrice },
    );
  }
  return { prices, eventEnded };
}

/**
 * 결제 요청 줄. 이벤트 코드는 `linePrices` 가 이벤트가로 계산한 줄에만 싣는다.
 * 끝난 이벤트 코드를 그대로 보내면 화면은 원래 가격인데 서버는 409 로 거절했고, 줄의 코드도 그대로라
 * 다시 결제해도 같은 409 였다(상점 검토 확정). 이제 화면에 보인 가격 그대로 결제된다.
 */
export function orderItems(
  cart: readonly CartLine[],
  prices: ReadonlyMap<string, { event?: string }>,
): CartLine[] {
  return cart.map(({ productId, qty }) => {
    const event = prices.get(productId)?.event;
    return event ? { productId, qty, event } : { productId, qty };
  });
}

/** 사람이 읽는 주문번호. UUID 전체는 길어서 앞 8자리만 — 내 주문 안에서 겹칠 일은 사실상 없다. */
export function orderNumber(orderId: string): string {
  return `YT-${orderId.slice(0, 8).toUpperCase()}`;
}
