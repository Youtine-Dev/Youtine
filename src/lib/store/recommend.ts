/**
 * 상점 '내 고민 성분' 추천: 순수 함수(서버 라우트·Vitest 공용).
 * 설계·결정: docs/plans/2026-12-02-store-recommend (사용자 결정 2026-12-02 "추천안 그대로").
 *
 * AI 를 부르지 않는다(Q1): 사람이 검수한 성분 지식(`ingredient_effects` 시드)과 상품 전성분을 잇는다.
 * 매칭은 `sameIngredient` 와 같은 규칙(별칭 키 교집합)이다. 부분 문자열로 잇지 않는다(3라운드 M6).
 *
 * ⛔ 상점 화면은 광고로 읽힐 수 있다(화장품법 제13조: 질병명·효능 표현 금지, Q3).
 *    그래서 결과에는 고민 이름을 싣지 않고 **상품에 실제로 든 성분 이름**만 담는다("○○ 포함").
 */

import { ingredientAliases, nameKey } from "@/lib/ingredientNames";
import type { SkinConcern, SkinType } from "@/types/skincare";

/** '내 고민'의 고민 8종 ↔ 성분 지식 시드의 고민 시나리오 8종: 이름만 다르고 1:1 이다(QA DB 실측 2026-12-02). */
export const CONCERN_SCENARIO: Readonly<Record<SkinConcern, string>> = {
  여드름: "여드름·트러블",
  모공: "넓은 모공",
  건조: "건조함",
  "민감·홍조": "민감·홍조",
  "색소·잡티": "색소침착·칙칙함",
  "주름·탄력": "주름·탄력 저하",
  각질: "각질·피부결",
  피지: "유분·번들거림",
};

export type EffectRow = {
  scenarioKind: "concern" | "skin_type";
  scenario: string;
  ingredient: string;
  relation: "helps" | "caution";
};

export type RecommendInput = {
  /** 판매 중 상품: 상점 '추천순'으로 정렬해 넘긴다(점수가 같으면 이 순서를 지킨다). */
  items: readonly { productId: string; ingredients: readonly string[] }[];
  effects: readonly EffectRow[];
  concerns: readonly SkinConcern[];
  skinType: SkinType | null;
  /** 이미 내 선반에 있는 상품: 추천에서 뺀다 */
  shelfIds: ReadonlySet<string>;
};

export type Recommendation = {
  productId: string;
  score: number;
  /** 고른 고민과 관련해 알려진 성분 중 이 상품에 든 것: **상품 라벨 표기 그대로**, 가중치 높은 순 */
  matched: string[];
  /** 내 피부 타입 주의 성분 중 이 상품에 든 것(라벨 표기) */
  cautions: string[];
};

/** 진열 상품의 이 비율 이상에 든 성분은 흔해서(글리세린류) 구분력이 없다. 가중치를 낮춘다. */
const COMMON_SHARE = 0.5;
const COMMON_WEIGHT = 0.25;
/** 피부 타입 주의 성분 하나당 감점(Q4: 빼지 않고 감점 + 칩) */
const CAUTION_PENALTY = 0.5;
export const MAX_RECOMMENDATIONS = 10;

const keysOf = (name: string) => ingredientAliases(name).map(nameKey);

/** 상품 성분 중 `ingredient` 와 같은 성분의 라벨 표기. 없으면 null. */
function labelFor(
  ingredient: string,
  labels: readonly { label: string; keys: ReadonlySet<string> }[],
): string | null {
  const wanted = keysOf(ingredient);
  return (
    labels.find(({ keys }) => wanted.some((key) => keys.has(key)))?.label ??
    null
  );
}

export function rankForConcerns(input: RecommendInput): Recommendation[] {
  if (input.concerns.length === 0) return [];

  const products = input.items
    .filter(
      (item) =>
        item.ingredients.length > 0 && !input.shelfIds.has(item.productId),
    )
    .map((item) => ({
      productId: item.productId,
      labels: item.ingredients.map((label) => ({
        label,
        keys: new Set(keysOf(label)),
      })),
    }));
  // 흔함은 성분이 있는 진열 상품 전체로 센다(선반에 있어 뺀 상품도 진열엔 있다)
  const catalog = input.items
    .filter((item) => item.ingredients.length > 0)
    .map((item) => new Set(item.ingredients.flatMap(keysOf)));

  const weight = new Map<string, number>();
  const weightOf = (ingredient: string) => {
    const cached = weight.get(ingredient);
    if (cached !== undefined) return cached;
    const wanted = keysOf(ingredient);
    const share =
      catalog.filter((keys) => wanted.some((key) => keys.has(key))).length /
      Math.max(1, catalog.length);
    const value = share >= COMMON_SHARE ? COMMON_WEIGHT : 1;
    weight.set(ingredient, value);
    return value;
  };

  const helps = (scenario: string) =>
    input.effects.filter(
      (row) =>
        row.scenarioKind === "concern" &&
        row.relation === "helps" &&
        row.scenario === scenario,
    );
  const cautionIngredients = input.skinType
    ? input.effects
        .filter(
          (row) =>
            row.scenarioKind === "skin_type" &&
            row.relation === "caution" &&
            row.scenario === input.skinType,
        )
        .map((row) => row.ingredient)
    : [];

  const ranked: Recommendation[] = [];
  for (const product of products) {
    let score = 0;
    // 라벨 표기 → 그 성분의 가장 큰 가중치(같은 성분이 고민 여럿에 걸려도 이름은 한 번만 보인다)
    const matched = new Map<string, number>();
    for (const concern of input.concerns) {
      for (const row of helps(CONCERN_SCENARIO[concern])) {
        const label = labelFor(row.ingredient, product.labels);
        if (!label) continue;
        const w = weightOf(row.ingredient);
        score += w;
        matched.set(label, Math.max(matched.get(label) ?? 0, w));
      }
    }
    if (matched.size === 0) continue;

    const cautions = [
      ...new Set(
        cautionIngredients
          .map((ingredient) => labelFor(ingredient, product.labels))
          .filter((label): label is string => label !== null),
      ),
    ];
    score -= cautions.length * CAUTION_PENALTY;
    if (score <= 0) continue;

    ranked.push({
      productId: product.productId,
      score,
      matched: [...matched].sort((a, b) => b[1] - a[1]).map(([label]) => label),
      cautions,
    });
  }

  // 점수가 같으면 들어온 순서(상점 추천순): sort 는 안정 정렬이다.
  return ranked.sort((a, b) => b.score - a.score).slice(0, MAX_RECOMMENDATIONS);
}
