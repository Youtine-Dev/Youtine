import { describe, expect, it } from "vitest";

import {
  defaultCapacityMl,
  estimateDaysLeft,
  estimateRemaining,
  matchShelfProduct,
  needsRefill,
  perUseMl,
  tallyUses,
} from "./capacity";

describe("카테고리 기본값", () => {
  it("자유 문자열 카테고리를 부분 일치로 잡는다", () => {
    expect(defaultCapacityMl("스킨케어 - 토너")).toBe(200);
    expect(defaultCapacityMl("toner")).toBe(200);
    expect(defaultCapacityMl("수분크림")).toBe(50);
  });

  it("선크림·아이크림은 크림보다 먼저 잡힌다(순서가 우선순위)", () => {
    expect(perUseMl("선크림")).toBe(1);
    expect(perUseMl("선케어(자외선차단제)")).toBe(1);
    expect(perUseMl("아이크림")).toBe(0.2);
    expect(perUseMl("클렌징젤")).toBe(1.5);
  });

  it("못 맞추면 기본값", () => {
    expect(defaultCapacityMl("미분류")).toBe(100);
    expect(perUseMl("")).toBe(1);
  });
});

describe("estimateRemaining", () => {
  it("0회면 가득", () => {
    expect(
      estimateRemaining({ capacityMl: 200, uses: 0, category: "토너" }),
    ).toEqual({ remainingMl: 200, ratio: 1 });
  });

  it("과사용이어도 음수가 되지 않는다", () => {
    expect(
      estimateRemaining({ capacityMl: 30, uses: 1000, category: "세럼" }),
    ).toEqual({ remainingMl: 0, ratio: 0 });
  });

  it("부동소수 꼬리를 남기지 않는다", () => {
    // 30 − 0.4×3 = 28.8 (그냥 빼면 28.799999999999997)
    expect(
      estimateRemaining({ capacityMl: 30, uses: 3, category: "세럼" })
        .remainingMl,
    ).toBe(28.8);
  });

  it("용량이 0 이하면 0 — 0 으로 나누지 않는다", () => {
    expect(
      estimateRemaining({ capacityMl: 0, uses: 1, category: "토너" }),
    ).toEqual({ remainingMl: 0, ratio: 0 });
  });
});

describe("needsRefill", () => {
  it("15% 경계는 포함", () => {
    expect(needsRefill({ ratio: 0.15, daysLeft: null })).toBe(true);
    expect(needsRefill({ ratio: 0.151, daysLeft: null })).toBe(false);
  });

  it("7일 경계는 포함, 속도를 모르면(null) 비율만 본다", () => {
    expect(needsRefill({ ratio: 0.9, daysLeft: 7 })).toBe(true);
    expect(needsRefill({ ratio: 0.9, daysLeft: 8 })).toBe(false);
    expect(needsRefill({ ratio: 0.9, daysLeft: null })).toBe(false);
  });
});

describe("estimateDaysLeft", () => {
  it("최근 기록이 없으면 null", () => {
    expect(
      estimateDaysLeft({
        remainingMl: 100,
        recentUses: 0,
        perUseMl: 2,
        openedDaysAgo: 30,
      }),
    ).toBeNull();
  });

  it("14일 창으로 나눈다", () => {
    // 하루 7×2/14 = 1ml → 100일
    expect(
      estimateDaysLeft({
        remainingMl: 100,
        recentUses: 7,
        perUseMl: 2,
        openedDaysAgo: 30,
      }),
    ).toBe(100);
  });

  it("개봉한 지 14일이 안 됐으면 개봉 뒤 일수로 나눈다", () => {
    // 이틀에 4번 × 1 = 하루 2ml → 10일
    expect(
      estimateDaysLeft({
        remainingMl: 20,
        recentUses: 4,
        perUseMl: 1,
        openedDaysAgo: 2,
      }),
    ).toBe(10);
  });
});

describe("matchShelfProduct", () => {
  const items = [
    { id: "toner", name: "라운드랩 1025 독도 토너" },
    { id: "cream", name: "QA여정 시카 판테놀 크림" },
  ];

  it("공백·대소문자를 무시하고 정확 일치 → 포함 순", () => {
    expect(matchShelfProduct("라운드랩 1025 독도토너", items)).toBe("toner");
    expect(matchShelfProduct("시카 판테놀 크림", items)).toBe("cream");
    expect(matchShelfProduct("   ", items)).toBeNull();
    expect(matchShelfProduct("레티놀 세럼", items)).toBeNull();
  });
});

describe("tallyUses", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 10, n));

  it("개봉 전 수행은 세지 않고, 최근 창은 따로 센다", () => {
    const tally = tallyUses({
      items: [{ id: "toner", name: "독도 토너", openedAt: day(5) }],
      steps: [
        { startedAt: day(1), usingProduct: ["독도 토너"] }, // 개봉 전
        { startedAt: day(6), usingProduct: ["독도 토너"] },
        // 한 단계에 같은 제품이 두 번 적혀도 1회
        { startedAt: day(12), usingProduct: ["독도 토너", "독도토너"] },
        { startedAt: day(13), usingProduct: [] },
      ],
      recentSince: day(10),
    });
    expect(tally.get("toner")).toEqual({ uses: 2, recentUses: 1 });
  });
});
