import { describe, expect, it } from "vitest";

import {
  addLine,
  eventKey,
  linePrices,
  cartSummary,
  clampQty,
  formatWon,
  MAX_LINES,
  orderItems,
  orderNumber,
  readCart,
  removeLines,
  setLineQty,
  withoutEvents,
} from "./cart";

describe("formatWon", () => {
  it("₩ + 천 단위 구분", () => {
    expect(formatWon(12900)).toBe("₩12,900");
    expect(formatWon(1900)).toBe("₩1,900");
    expect(formatWon(1234500)).toBe("₩1,234,500");
    expect(formatWon(0)).toBe("₩0");
  });
});

describe("clampQty", () => {
  it("1~10 정수로 자른다", () => {
    expect(clampQty(0)).toBe(1);
    expect(clampQty(-3)).toBe(1);
    expect(clampQty(11)).toBe(10);
    expect(clampQty(3.7)).toBe(3);
    expect(clampQty(Number.NaN)).toBe(1);
    expect(clampQty("5")).toBe(1);
  });
});

describe("addLine", () => {
  it("같은 상품은 수량을 더하고 상한에서 멈춘다", () => {
    const one = addLine([], "a", 2) ?? [];
    expect(addLine(one, "a", 3)).toEqual([{ productId: "a", qty: 5 }]);
    expect(addLine(one, "a", 50)).toEqual([{ productId: "a", qty: 10 }]);
  });

  it("품목이 가득이면 새 상품은 null, 있던 상품은 담긴다", () => {
    const full = Array.from({ length: MAX_LINES }, (_, i) => ({
      productId: `p${i}`,
      qty: 1,
    }));
    expect(addLine(full, "new", 1)).toBeNull();
    expect(addLine(full, "p0", 1)?.[0]).toEqual({ productId: "p0", qty: 2 });
  });
});

describe("readCart", () => {
  // 상품 id 는 UUID 다(products.id)
  const A = "00000000-0000-4000-8000-00000000000a";
  const B = "00000000-0000-4000-8000-00000000000b";
  const C = "00000000-0000-4000-8000-00000000000c";

  it("깨진 항목은 버리고 같은 상품은 합친다", () => {
    expect(
      readCart([
        { productId: A, qty: 2 },
        { productId: A, qty: 1 },
        { productId: "", qty: 1 },
        { productId: "x".repeat(37), qty: 1 },
        { qty: 1 },
        null,
        A,
        { productId: B, qty: 99 },
        { productId: C },
      ]),
    ).toEqual([
      { productId: A, qty: 3 },
      { productId: B, qty: 10 },
      { productId: C, qty: 1 },
    ]);
    expect(readCart(null)).toEqual([]);
    expect(readCart({ productId: A })).toEqual([]);
  });

  // 손상된 id(",")가 남으면 가격 조회가 400 이 되고 그 줄을 뺄 화면도 안 그려졌다(상점 검토 확정)
  it("UUID 가 아닌 id 는 버린다", () => {
    expect(readCart([{ productId: ",", qty: 1 }])).toEqual([]);
    expect(readCart([{ productId: "abc", qty: 1 }])).toEqual([]);
  });
});

describe("setLineQty / removeLines", () => {
  const cart = [
    { productId: "a", qty: 1 },
    { productId: "b", qty: 2 },
  ];

  it("수량 변경도 상한을 지킨다", () => {
    expect(setLineQty(cart, "b", 0)).toEqual([
      { productId: "a", qty: 1 },
      { productId: "b", qty: 1 },
    ]);
  });

  it("고른 것만 지운다", () => {
    expect(removeLines(cart, ["a"])).toEqual([{ productId: "b", qty: 2 }]);
  });
});

describe("cartSummary", () => {
  it("합계·정가 합계·절약액, 내려간 상품은 missing", () => {
    const prices = new Map([
      ["a", { price: 12900, listPrice: 16000 }],
      ["b", { price: 1900, listPrice: null }],
      // 정가가 판매가보다 작은 잘못된 값 — 절약액이 음수가 되면 안 된다
      ["c", { price: 5000, listPrice: 4000 }],
    ]);
    expect(
      cartSummary(
        [
          { productId: "a", qty: 2 },
          { productId: "b", qty: 3 },
          { productId: "c", qty: 1 },
          { productId: "gone", qty: 1 },
        ],
        prices,
      ),
    ).toEqual({
      count: 6,
      total: 12900 * 2 + 1900 * 3 + 5000,
      listTotal: 16000 * 2 + 1900 * 3 + 5000,
      saved: (16000 - 12900) * 2,
      missing: ["gone"],
    });
  });
});

describe("orderNumber", () => {
  it("UUID 앞 8자리를 대문자로", () => {
    expect(orderNumber("3f9a21c0-1111-4222-8333-444455556666")).toBe(
      "YT-3F9A21C0",
    );
  });
});

describe("이벤트 줄(015)", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";

  it("이벤트 코드를 읽고, 모양이 틀린 코드는 버린다(줄은 남긴다)", () => {
    expect(
      readCart([
        { productId: A, qty: 1, event: "EVT1W1NT" },
        { productId: B, qty: 1, event: "not a code" },
      ]),
    ).toEqual([
      { productId: A, qty: 1, event: "EVT1W1NT" },
      { productId: B, qty: 1 },
    ]);
  });

  it("이벤트로 다시 담으면 이벤트가 붙고, 이벤트 없이 담으면 원래 이벤트를 지킨다", () => {
    const plain = addLine([], A, 1) ?? [];
    const evented = addLine(plain, A, 1, "EVT1W1NT") ?? [];
    expect(evented).toEqual([{ productId: A, qty: 2, event: "EVT1W1NT" }]);
    expect(addLine(evented, A, 1)).toEqual([
      { productId: A, qty: 3, event: "EVT1W1NT" },
    ]);
    expect(setLineQty(evented, A, 5)).toEqual([
      { productId: A, qty: 5, event: "EVT1W1NT" },
    ]);
  });

  it("열린 이벤트면 이벤트가, 끝났으면 원래 가격 + 끝났다고 알린다", () => {
    const cart = [
      { productId: A, qty: 2, event: "EVT1W1NT" },
      { productId: B, qty: 1, event: "EVT2SN3A" },
    ];
    const base = new Map([
      [A, { price: 20900, listPrice: null }],
      [B, { price: 17900, listPrice: 24000 }],
    ]);
    const events = new Map([[eventKey("EVT1W1NT", A), 16720]]);
    const { prices, eventEnded } = linePrices(cart, base, events);
    expect(prices.get(A)).toEqual({
      price: 16720,
      listPrice: 20900,
      event: "EVT1W1NT",
    });
    expect(prices.get(B)).toEqual({ price: 17900, listPrice: 24000 });
    expect(eventEnded).toEqual([B]);
    expect(cartSummary(cart, prices).total).toBe(16720 * 2 + 17900);
  });

  // 끝난 이벤트 코드를 그대로 보내 결제가 409 로 계속 막혔다(상점 검토 확정)
  it("결제 요청에는 이벤트가로 계산된 줄만 이벤트 코드를 싣는다", () => {
    const C = "33333333-3333-4333-8333-333333333333";
    const cart = [
      { productId: A, qty: 2, event: "EVT1W1NT" },
      // 끝난 이벤트
      { productId: B, qty: 1, event: "EVT2SN3A" },
      // 할인 없는 이벤트(포인트 배수만): 이벤트가 = 판매가
      { productId: C, qty: 1, event: "EVT1W1NT" },
    ];
    const base = new Map([
      [A, { price: 20900, listPrice: null }],
      [B, { price: 17900, listPrice: 24000 }],
      [C, { price: 9900, listPrice: null }],
    ]);
    const events = new Map([
      [eventKey("EVT1W1NT", A), 16720],
      [eventKey("EVT1W1NT", C), 9900],
    ]);
    expect(orderItems(cart, linePrices(cart, base, events).prices)).toEqual([
      { productId: A, qty: 2, event: "EVT1W1NT" },
      { productId: B, qty: 1 },
      { productId: C, qty: 1 },
    ]);
  });

  it("서버가 끝났다고 한 줄만 이벤트 코드를 뗀다", () => {
    expect(
      withoutEvents(
        [
          { productId: A, qty: 2, event: "EVT1W1NT" },
          { productId: B, qty: 1, event: "EVT2SN3A" },
        ],
        [B],
      ),
    ).toEqual([
      { productId: A, qty: 2, event: "EVT1W1NT" },
      { productId: B, qty: 1 },
    ]);
  });
});
