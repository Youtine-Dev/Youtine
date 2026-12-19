import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  discountRate,
  isNewItem,
  queryCatalog,
  STORE_CATEGORY_RULES,
  storeCategory,
  type CatalogRow,
} from "./catalog";

describe("storeCategory", () => {
  it.each([
    [{ category: "수분크림", name: "" }, "cream"],
    [{ category: "선케어(자외선차단제)", name: "" }, "sun"],
    [{ category: "크림", name: "톤업 선크림" }, "cream"],
    [{ category: "선크림", name: "" }, "sun"],
    [{ category: "스킨케어 - 토너", name: "" }, "toner"],
    [{ category: "토너패드", name: "" }, "toner"],
    [{ category: "클렌징폼", name: "" }, "cleansing"],
    [{ category: "모델링 마스크", name: "" }, "mask"],
    [{ category: "앰플", name: "" }, "serum"],
    [{ category: "Toner", name: "" }, "toner"],
    // 카테고리가 "모름"이면 제품명으로
    [{ category: "미분류", name: "라운드랩 1025 독도 토너" }, "toner"],
    // "선" 한 글자로 잡지 않는다
    [{ category: "미분류", name: "톤 개선 세럼" }, "serum"],
    [{ category: "향수", name: "오 드 퍼퓸" }, "etc"],
  ])("%j → %s", (input, key) => {
    expect(storeCategory(input)).toBe(key);
  });

  it("시드 SQL 과 같은 정규식을 쓴다(가격 묶음과 필터 묶음이 갈라지지 않게)", () => {
    const seed = readFileSync(
      join(process.cwd(), "db/seeds/003_store_items.sql"),
      "utf8",
    );
    for (const [key, pattern] of STORE_CATEGORY_RULES) {
      expect(seed).toContain(`p.category REGEXP '${pattern}' THEN '${key}'`);
      expect(seed).toContain(`p.name REGEXP '${pattern}' THEN '${key}'`);
    }
  });
});

describe("discountRate", () => {
  it("내림한 정수 %", () => {
    expect(discountRate(12900, 16000)).toBe(19);
    expect(discountRate(1900, 2500)).toBe(24);
  });

  it("정가가 없거나 판매가 이하이면 null", () => {
    expect(discountRate(12900, null)).toBeNull();
    expect(discountRate(12900, undefined)).toBeNull();
    expect(discountRate(12900, 12900)).toBeNull();
    expect(discountRate(12900, 10000)).toBeNull();
    // 1% 미만은 할인으로 보이지 않는다
    expect(discountRate(9950, 10000)).toBeNull();
  });
});

describe("isNewItem", () => {
  const now = Date.parse("2026-11-18T00:00:00Z");
  it("14일 안이면 NEW", () => {
    expect(isNewItem("2026-11-05T00:00:00Z", now)).toBe(true);
    expect(isNewItem("2026-11-03T00:00:00Z", now)).toBe(false);
    expect(isNewItem("", now)).toBe(false);
  });
});

describe("queryCatalog", () => {
  const row = (over: Partial<CatalogRow>): CatalogRow => ({
    productId: "id",
    name: "",
    brand: "",
    category: "",
    price: 10000,
    listPrice: null,
    createdAt: "2026-11-01T00:00:00Z",
    shelfCount: 0,
    ...over,
  });
  const rows = [
    row({
      productId: "a",
      name: "1025 독도 토너",
      brand: "라운드랩",
      category: "토너",
      price: 20900,
      shelfCount: 3,
    }),
    row({
      productId: "b",
      name: "독도 크림",
      brand: "라운드랩",
      category: "크림",
      price: 19900,
      listPrice: 29000,
      shelfCount: 5,
    }),
    row({
      productId: "c",
      name: "시카 앰플",
      brand: "이니스프리",
      category: "앰플",
      price: 24900,
      listPrice: 29000,
      createdAt: "2026-11-10T00:00:00Z",
    }),
  ];
  const ids = (list: CatalogRow[]) => list.map((r) => r.productId);

  it("검색어 토큰마다 AND, 이름·브랜드·카테고리 부분 일치", () => {
    expect(ids(queryCatalog(rows, { q: "독도" }))).toEqual(["b", "a"]);
    expect(ids(queryCatalog(rows, { q: "라운드랩 토너" }))).toEqual(["a"]);
    expect(ids(queryCatalog(rows, { q: "없는것" }))).toEqual([]);
  });

  it("브랜드는 정확히 일치, 카테고리는 묶음으로", () => {
    expect(ids(queryCatalog(rows, { brand: "이니스프리" }))).toEqual(["c"]);
    expect(ids(queryCatalog(rows, { brand: "라운드" }))).toEqual([]);
    expect(ids(queryCatalog(rows, { category: "serum" }))).toEqual(["c"]);
  });

  it("정렬", () => {
    expect(ids(queryCatalog(rows, {}))).toEqual(["b", "a", "c"]);
    expect(ids(queryCatalog(rows, { sort: "new" }))).toEqual(["c", "a", "b"]);
    expect(ids(queryCatalog(rows, { sort: "priceAsc" }))).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(ids(queryCatalog(rows, { sort: "priceDesc" }))).toEqual([
      "c",
      "a",
      "b",
    ]);
    // b 31%, c 14%, a 할인 없음
    expect(ids(queryCatalog(rows, { sort: "discount" }))).toEqual([
      "b",
      "c",
      "a",
    ]);
  });
});
