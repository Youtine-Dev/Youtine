import { describe, expect, it } from "vitest";

import {
  addLine,
  cartSummary,
  clampQty,
  formatWon,
  MAX_LINES,
  orderNumber,
  readCart,
  removeLines,
  setLineQty,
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
