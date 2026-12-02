/**
 * 상점 진열 — 카테고리 묶기·검색·정렬. 순수 함수라 서버(`/api/store/items`)와 테스트가 함께 쓴다.
 *
 * `products.category` 는 자유 문자열(AI 추출·사용자 입력)이라 "수분크림"·"선케어(자외선차단제)"·
 * "스킨케어 - 토너" 처럼 제각각이다. 상점 필터는 이걸 몇 묶음으로 접어서 보여 준다.
 */

export type StoreCategoryKey =
  "toner" | "serum" | "cream" | "sun" | "cleansing" | "mask" | "etc";

/** 화면에 칩으로 늘어놓는 순서(바르는 순서에 가깝게). 매칭 우선순위와는 다르다 — 아래 RULES. */
export const STORE_CATEGORY_LABELS: Readonly<Record<StoreCategoryKey, string>> =
  {
    toner: "토너",
    serum: "세럼",
    cream: "크림",
    sun: "선케어",
    cleansing: "클렌징",
    mask: "마스크팩",
    etc: "기타",
  };

/**
 * 위에서부터 먼저 맞는 묶음을 쓴다 — "선크림"이 크림보다, "클렌징 폼"이 마스크보다 먼저다.
 * "선" 한 글자로 잡지 않는다: "톤 개선 세럼"·"선물세트"가 선케어로 빠진다.
 *
 * ⚠️ 정규식 문자열은 `db/seeds/003_store_items.sql`(시연 가격의 기준가 묶음)과 **글자 그대로 같아야**
 *    한다. 같은 문자열을 MariaDB `REGEXP`(PCRE, _ci 콜레이션이라 대소문자 무시)와 JS `RegExp(…, "i")`
 *    가 함께 쓴다. `catalog.test.ts` 가 시드 파일에 이 문자열이 그대로 있는지 확인한다.
 */
export const STORE_CATEGORY_RULES: ReadonlyArray<
  readonly [Exclude<StoreCategoryKey, "etc">, string]
> = [
  [
    "sun",
    "선(크림|케어|스틱|세럼|젤|로션|블록|쿠션|스크린|밀크|플루이드|스프레이)|자외선|sun|spf",
  ],
  ["cleansing", "클렌|세안|폼|cleans"],
  ["mask", "마스크|팩|mask"],
  ["serum", "세럼|앰플|에센스|부스터|serum|ampoule|essence"],
  ["cream", "크림|로션|에멀|젤|cream|lotion|emulsion|gel"],
  ["toner", "토너|스킨|미스트|패드|toner|mist|pad"],
];

const COMPILED = STORE_CATEGORY_RULES.map(
  ([key, pattern]) => [key, new RegExp(pattern, "i")] as const,
);

function match(text: string): StoreCategoryKey | null {
  return COMPILED.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** 카테고리로 먼저 정하고, 못 정하면("미분류" 등) 제품명으로, 그래도 못 정하면 기타. 시드와 같은 규칙. */
export function storeCategory(input: {
  category: string;
  name: string;
}): StoreCategoryKey {
  return match(input.category) ?? match(input.name) ?? "etc";
}

export function isStoreCategoryKey(value: string): value is StoreCategoryKey {
  return Object.hasOwn(STORE_CATEGORY_LABELS, value);
}

/** 정렬 — 기본은 추천(담긴 사람 수). */
export const STORE_SORTS = {
  popular: "추천순",
  new: "신상품순",
  priceAsc: "낮은 가격순",
  priceDesc: "높은 가격순",
  discount: "할인율순",
} as const;

export type StoreSort = keyof typeof STORE_SORTS;

export function isStoreSort(value: string): value is StoreSort {
  return Object.hasOwn(STORE_SORTS, value);
}

/** 카탈로그에 들어온 지 이 기간 안이면 NEW 배지. */
const NEW_WINDOW_MS = 14 * 86_400_000;

export function isNewItem(createdAt: string, now: number): boolean {
  const time = Date.parse(createdAt);
  return Number.isFinite(time) && now - time <= NEW_WINDOW_MS;
}

/** 할인율(%) — 정가가 없거나 판매가 이하이면 `null`. 내림한다(실제보다 크게 말하지 않는다). */
export function discountRate(
  price: number,
  listPrice: number | null | undefined,
): number | null {
  if (!listPrice || listPrice <= price) return null;
  const rate = Math.floor((1 - price / listPrice) * 100);
  return rate >= 1 ? rate : null;
}

/** 필터·정렬이 보는 최소 모양. */
export type CatalogRow = {
  productId: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  listPrice: number | null;
  createdAt: string;
  shelfCount: number;
};

export type CatalogQuery = {
  q?: string;
  brand?: string;
  category?: StoreCategoryKey;
  sort?: StoreSort;
};

/**
 * 검색어는 공백으로 나눈 토큰마다 AND, 이름·브랜드·카테고리 부분 일치(대소문자 무시) —
 * `/api/products/popular` 의 `?q=` 와 같은 규칙이다. 판정이 어긋나면 같은 검색어에 한쪽만 걸린다.
 */
export function queryCatalog<T extends CatalogRow>(
  rows: readonly T[],
  query: CatalogQuery,
): T[] {
  const tokens = (query.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);

  const filtered = rows.filter((row) => {
    if (query.brand && row.brand !== query.brand) return false;
    if (query.category && storeCategory(row) !== query.category) return false;
    if (tokens.length === 0) return true;
    const haystack = `${row.name} ${row.brand} ${row.category}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });

  const byNew = (a: T, b: T) => b.createdAt.localeCompare(a.createdAt);
  const compare: Record<StoreSort, (a: T, b: T) => number> = {
    popular: (a, b) => b.shelfCount - a.shelfCount || byNew(a, b),
    new: byNew,
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    discount: (a, b) =>
      (discountRate(b.price, b.listPrice) ?? 0) -
        (discountRate(a.price, a.listPrice) ?? 0) || a.price - b.price,
  };
  // 마지막 기준은 id — 같은 값끼리 순서가 요청마다 바뀌면 그리드가 깜빡인다.
  return filtered.sort(
    (a, b) =>
      compare[query.sort ?? "popular"](a, b) ||
      a.productId.localeCompare(b.productId),
  );
}
