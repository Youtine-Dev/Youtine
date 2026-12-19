import { describe, expect, it } from "vitest";

import { SKIN_CONCERNS } from "@/types/skincare";

import {
  CONCERN_SCENARIO,
  type EffectRow,
  MAX_RECOMMENDATIONS,
  rankForConcerns,
} from "./recommend";

const helps = (scenario: string, ingredient: string): EffectRow => ({
  scenarioKind: "concern",
  scenario,
  ingredient,
  relation: "helps",
});
const caution = (scenario: string, ingredient: string): EffectRow => ({
  scenarioKind: "skin_type",
  scenario,
  ingredient,
  relation: "caution",
});

const EFFECTS = [
  helps("여드름·트러블", "살리실릭애씨드"),
  helps("여드름·트러블", "나이아신아마이드"),
  helps("넓은 모공", "나이아신아마이드"),
  helps("건조함", "글리세린"),
  helps("건조함", "히알루론산(소듐하이알루로네이트)"),
  caution("민감성", "향료"),
];

const item = (productId: string, ingredients: string[]) => ({
  productId,
  ingredients,
});

/** 고민 성분이 없는 진열 상품: 테스트 성분이 '흔한 성분'(진열 절반 이상)이 되지 않게 채운다 */
const fillers = ["f1", "f2", "f3"].map((id) => item(id, ["정제수"]));

const base = {
  effects: EFFECTS,
  skinType: null,
  shelfIds: new Set<string>(),
};

describe("CONCERN_SCENARIO", () => {
  it("'내 고민' 8종이 빠짐없이 시드 시나리오에 대응한다", () => {
    expect(Object.keys(CONCERN_SCENARIO).sort()).toEqual(
      [...SKIN_CONCERNS].sort(),
    );
  });
});

describe("rankForConcerns", () => {
  it("고민을 안 골랐으면 추천이 없다", () => {
    expect(
      rankForConcerns({
        ...base,
        concerns: [],
        items: [item("a", ["살리실릭애씨드"])],
      }),
    ).toEqual([]);
  });

  it("동의어로 잇고 라벨 표기 그대로 돌려준다. 부분 문자열은 잇지 않는다", () => {
    const [top] = rankForConcerns({
      ...base,
      concerns: ["건조"],
      items: [
        item("a", ["정제수", "소듐하이알루로네이트"]),
        // '에틸헥실글리세린'은 글리세린이 아니다(3라운드 M6)
        item("b", ["정제수", "에틸헥실글리세린"]),
      ],
    });
    expect(top).toMatchObject({
      productId: "a",
      matched: ["소듐하이알루로네이트"],
    });
  });

  it("같은 성분이 고민 둘에 걸리면 점수는 두 번, 이름은 한 번", () => {
    const [top] = rankForConcerns({
      ...base,
      concerns: ["여드름", "모공"],
      items: [item("a", ["나이아신아마이드"]), ...fillers],
    });
    expect(top.score).toBe(2);
    expect(top.matched).toEqual(["나이아신아마이드"]);
  });

  it("진열 절반 이상에 든 흔한 성분은 가중치가 낮다", () => {
    const ranked = rankForConcerns({
      ...base,
      concerns: ["건조"],
      items: [
        item("common", ["글리세린"]),
        item("rare", ["히알루론산"]),
        item("x", ["글리세린", "부틸렌글라이콜"]),
      ],
    });
    expect(ranked.map((r) => r.productId)).toEqual(["rare", "common", "x"]);
    expect(ranked.find((r) => r.productId === "common")?.score).toBe(0.25);
  });

  it("선반에 있는 상품·성분 없는 상품은 뺀다", () => {
    expect(
      rankForConcerns({
        ...base,
        shelfIds: new Set(["owned"]),
        concerns: ["여드름"],
        items: [item("owned", ["살리실릭애씨드"]), item("empty", [])],
      }),
    ).toEqual([]);
  });

  it("피부 타입 주의 성분은 빼지 않고 감점 + 칩", () => {
    const ranked = rankForConcerns({
      ...base,
      skinType: "민감성",
      concerns: ["여드름"],
      items: [
        item("fragrant", ["살리실릭애씨드", "나이아신아마이드", "향료"]),
        item("plain", ["살리실릭애씨드"]),
        ...fillers,
      ],
    });
    expect(ranked[0]).toMatchObject({
      productId: "fragrant",
      score: 1.5,
      cautions: ["향료"],
    });
    expect(ranked[1]).toMatchObject({ productId: "plain", cautions: [] });
  });

  it(`상위 ${MAX_RECOMMENDATIONS}개까지, 동점이면 들어온 순서(상점 추천순)`, () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      item(`p${i}`, ["살리실릭애씨드"]),
    );
    const ranked = rankForConcerns({
      ...base,
      concerns: ["여드름"],
      items: many,
    });
    expect(ranked).toHaveLength(MAX_RECOMMENDATIONS);
    expect(ranked[0].productId).toBe("p0");
  });
});
