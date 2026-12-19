import { describe, expect, it } from "vitest";

import { toSellableRow, toStoreOrders } from "./rows";

describe("toSellableRow", () => {
  it("문자열 숫자도 받고, 브랜드 미상은 빈 문자열", () => {
    expect(
      toSellableRow({
        product_id: "a",
        price: "12900",
        name: "토너",
        brand: null,
      }),
    ).toEqual({ productId: "a", price: 12900, name: "토너", brand: "" });
  });

  it("가격·이름이 없으면 버린다", () => {
    expect(
      toSellableRow({ product_id: "a", price: null, name: "x" }),
    ).toBeNull();
    expect(toSellableRow({ product_id: "a", price: 1, name: "" })).toBeNull();
    expect(toSellableRow(null)).toBeNull();
  });
});

describe("toStoreOrders", () => {
  it("품목을 order_id 로 묶고 주문 순서를 지킨다", () => {
    const orders = toStoreOrders(
      [
        {
          id: "o2",
          total: 3800,
          created_at: new Date("2026-11-18T03:00:00Z"),
          // 015 의 포인트 사용액. 문자열로 와도 숫자로 읽는다.
          points_used: "1020",
        },
        { id: "o1", total: "12900", created_at: "2026-11-17T03:00:00.000Z" },
      ],
      [
        {
          order_id: "o1",
          product_id: "a",
          qty: 1,
          unit_price: 12900,
          name: "토너",
          brand: "라운드랩",
          image: null,
          category: "토너",
        },
        {
          order_id: "o2",
          product_id: "b",
          qty: 2,
          unit_price: 1900,
          name: "마스크",
          brand: "",
          image: "data:x",
          category: null,
        },
        { order_id: "o2", product_id: "broken", qty: null, unit_price: 1 },
      ],
    );
    expect(orders).toEqual([
      {
        id: "o2",
        status: "paid",
        total: 3800,
        pointsUsed: 1020,
        createdAt: "2026-11-18T03:00:00.000Z",
        items: [
          {
            productId: "b",
            qty: 2,
            unitPrice: 1900,
            name: "마스크",
            brand: "",
            image: "data:x",
            category: null,
          },
        ],
      },
      {
        id: "o1",
        status: "paid",
        total: 12900,
        // 015 전 주문(컬럼 없음)은 0
        pointsUsed: 0,
        createdAt: "2026-11-17T03:00:00.000Z",
        items: [
          {
            productId: "a",
            qty: 1,
            unitPrice: 12900,
            name: "토너",
            brand: "라운드랩",
            image: undefined,
            category: "토너",
          },
        ],
      },
    ]);
  });
});
