import { describe, expect, it } from "vitest";

import {
  buildRoutinePrompt,
  narrowSkinTraits,
  type RoutineInput,
} from "./routine";

describe("narrowSkinTraits", () => {
  it("없거나 null 이면 미입력(null·[])이다 — 피부 타입을 안 고른 사용자도 루틴을 만든다", () => {
    expect(narrowSkinTraits({})).toEqual({ skinType: null, skinConcerns: [] });
    expect(narrowSkinTraits({ skinType: null, skinConcerns: null })).toEqual({
      skinType: null,
      skinConcerns: [],
    });
  });

  it("목록 안의 값은 통과하고, 고민은 중복을 걷어 목록 순서로 맞춘다", () => {
    expect(
      narrowSkinTraits({
        skinType: "지성",
        skinConcerns: ["피지", "여드름", "모공", "여드름"],
      }),
    ).toEqual({ skinType: "지성", skinConcerns: ["여드름", "모공", "피지"] });
  });

  it("목록 밖 값이 하나라도 있으면 거부(null)한다 — 조용히 거르지 않는다", () => {
    expect(narrowSkinTraits({ skinType: "아토피" })).toBeNull();
    expect(narrowSkinTraits({ skinType: "" })).toBeNull();
    expect(narrowSkinTraits({ skinType: 1 })).toBeNull();
    expect(narrowSkinTraits({ skinConcerns: ["여드름", "탈모"] })).toBeNull();
    // 표기가 다른 같은 말도 목록 밖이다(가운뎃점 대신 빗금)
    expect(narrowSkinTraits({ skinConcerns: ["민감/홍조"] })).toBeNull();
    expect(narrowSkinTraits({ skinConcerns: "여드름" })).toBeNull();
    expect(
      narrowSkinTraits({ skinConcerns: Array(9).fill("여드름") }),
    ).toBeNull();
  });
});

const BASE: RoutineInput = {
  wonder: "모공이 넓어요",
  usableTime: { morning: "5분", evening: "10분" },
  products: [
    { productName: "토너A", category: "토너", ingredients: ["정제수"] },
  ],
  skinType: null,
  skinConcerns: [],
};

describe("buildRoutinePrompt — 피부 타입·고민", () => {
  it("고른 값이 있으면 입력 JSON 과 규칙 1-1 에 들어간다", () => {
    const prompt = buildRoutinePrompt({
      ...BASE,
      skinType: "지성",
      skinConcerns: ["여드름", "모공"],
    });
    expect(prompt).toContain('"skin_type": "지성"');
    expect(prompt).toMatch(/"skin_concerns": \[\s*"여드름",\s*"모공"\s*\]/);
    expect(prompt).toContain("1-1. 입력에 있는 skin_type");
    // 규칙 1-1 은 규칙 1 과 2 사이에 있어야 한다(번호 순서)
    expect(prompt.indexOf("1-1.")).toBeGreaterThan(prompt.indexOf("1. wonder"));
    expect(prompt.indexOf("1-1.")).toBeLessThan(prompt.indexOf("\n2. "));
  });

  it("하나만 골라도 그것만 들어가고 규칙 1-1 은 붙는다", () => {
    const prompt = buildRoutinePrompt({ ...BASE, skinType: "건성" });
    expect(prompt).toContain('"skin_type": "건성"');
    expect(prompt).not.toContain('"skin_concerns"');
    expect(prompt).toContain("1-1.");
  });

  it("미입력이면 키와 규칙 1-1 이 통째로 빠진다", () => {
    const prompt = buildRoutinePrompt(BASE);
    expect(prompt).not.toContain("skin_type");
    expect(prompt).not.toContain("skin_concerns");
    expect(prompt).not.toContain("1-1.");
    // 나머지 계약은 그대로
    expect(prompt).toContain('"wonder": "모공이 넓어요"');
    expect(prompt).toContain('"concern_summary": string');
  });
});
