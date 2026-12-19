import { describe, expect, it } from "vitest";

import { narrowOrderLines, priceOrder } from "./order";

describe("narrowOrderLines", () => {
  it("정상 본문", () => {
    expect(
      narrowOrderLines({
        items: [
          { productId: " a ", qty: 2 },
          { productId: "b", qty: 10 },
        ],
      }),
    ).toEqual([
      { productId: "a", qty: 2 },
      { productId: "b", qty: 10 },
    ]);
  });

  it("클라이언트가 보낸 가격은 읽지 않는다", () => {
    expect(
      narrowOrderLines({
        items: [{ productId: "a", qty: 1, price: 1, unitPrice: 1 }],
        total: 1,
      }),
    ).toEqual([{ productId: "a", qty: 1 }]);
  });

  it.each([
    [{}, "주문할 상품이 없습니다."],
    [{ items: [] }, "주문할 상품이 없습니다."],
    [{ items: "a" }, "주문할 상품이 없습니다."],
    [
      {
        items: Array.from({ length: 21 }, (_, i) => ({
          productId: `p${i}`,
          qty: 1,
        })),
      },
      "한 번에 20개 상품까지 주문할 수 있습니다.",
    ],
    [{ items: [null] }, "1번째 상품이 객체가 아닙니다."],
    [{ items: [{ qty: 1 }] }, "1번째 상품의 productId 가 올바르지 않습니다."],
    [
      { items: [{ productId: "x".repeat(37), qty: 1 }] },
      "1번째 상품의 productId 가 올바르지 않습니다.",
    ],
    [
      { items: [{ productId: "a", qty: 0 }] },
      "1번째 상품의 수량은 1~10개여야 합니다.",
    ],
    [
      { items: [{ productId: "a", qty: 11 }] },
      "1번째 상품의 수량은 1~10개여야 합니다.",
    ],
    [
      { items: [{ productId: "a", qty: "2" }] },
      "1번째 상품의 수량은 1~10개여야 합니다.",
    ],
    // 소수는 잘라 저장하지 않는다(2.9 → 2 로 조용히 저장되던 것)
    [
      { items: [{ productId: "a", qty: 2.9 }] },
      "1번째 상품의 수량은 1~10개여야 합니다.",
    ],
    [
      {
        items: [
          { productId: "a", qty: 6 },
          { productId: "a", qty: 6 },
        ],
      },
      "2번째 상품이 앞 상품과 겹칩니다.",
    ],
  ])("거부: %j", (body, message) => {
    expect(narrowOrderLines(body)).toBe(message);
  });
});

describe("priceOrder", () => {
  const sellable = [
    { productId: "a", price: 12900, name: "토너", brand: "라운드랩" },
    { productId: "b", price: 1900, name: "마스크", brand: "" },
  ];

  it("DB 가격으로 합계를 낸다", () => {
    expect(
      priceOrder(
        [
          { productId: "a", qty: 2 },
          { productId: "b", qty: 3 },
        ],
        sellable,
      ),
    ).toEqual({
      items: [
        { ...sellable[0], qty: 2 },
        { ...sellable[1], qty: 3 },
      ],
      total: 12900 * 2 + 1900 * 3,
    });
  });

  it("판매 중이 아닌 상품이 하나라도 있으면 전부 거절", () => {
    expect(
      priceOrder(
        [
          { productId: "a", qty: 1 },
          { productId: "gone", qty: 1 },
        ],
        sellable,
      ),
    ).toEqual({ missing: ["gone"] });
  });
});
