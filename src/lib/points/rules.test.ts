import { describe, expect, it } from "vitest";

import {
  awardDay,
  checkSpend,
  DAILY_ROUTINE_AWARD_CAP,
  eventSpendable,
  daysToNextBonus,
  eventPrice,
  FRESH_RUN_MS,
  isEventOpen,
  kstDay,
  ROUTINE_POINTS,
  routineAward,
  streakBonus,
  streakDays,
} from "./rules";

describe("kstDay", () => {
  it("한국 시각으로 날짜를 자른다(UTC 15시 = 다음 날 0시)", () => {
    expect(kstDay(new Date("2026-12-19T14:59:59Z"))).toBe("2026-12-19");
    expect(kstDay(new Date("2026-12-19T15:00:00Z"))).toBe("2026-12-20");
  });
});

describe("awardDay", () => {
  // KST 2026-12-19 12:00
  const now = new Date("2026-12-19T03:00:00Z");
  const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);

  it("방금 끝난 수행은 서버 날짜로 적립한다", () => {
    expect(awardDay(at(-10 * 60_000), now)).toBe("2026-12-19");
  });

  it("지난 날짜로 보낸 수행은 적립하지 않는다(과거 날짜마다 포인트가 쌓이던 길)", () => {
    expect(awardDay(new Date("2021-06-01T01:10:00Z"), now)).toBeNull();
    expect(awardDay(at(-FRESH_RUN_MS - 1), now)).toBeNull();
  });

  it("시계 오차 폭 안은 받아 주고, 그보다 앞선 시각은 받지 않는다", () => {
    expect(awardDay(at(-FRESH_RUN_MS), now)).toBe("2026-12-19");
    expect(awardDay(at(60_000), now)).toBe("2026-12-19");
    expect(awardDay(at(FRESH_RUN_MS + 1), now)).toBeNull();
  });

  it("자정 직전에 끝나 자정 뒤에 올라온 수행은 보낸 날짜가 아니라 서버 날짜로 센다", () => {
    const afterMidnight = new Date("2026-12-19T15:00:30Z"); // KST 12-20 00:00:30
    expect(awardDay(new Date("2026-12-19T14:58:00Z"), afterMidnight)).toBe(
      "2026-12-20",
    );
  });
});

describe("streakDays", () => {
  const days = ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"];

  it("오늘 했으면 오늘부터 거꾸로 센다", () => {
    expect(streakDays([...days, "2026-12-19"], "2026-12-19")).toBe(5);
  });

  it("오늘 아직 안 했으면 어제까지의 연속을 보인다(0 으로 떨어지지 않는다)", () => {
    expect(streakDays(days, "2026-12-19")).toBe(4);
  });

  it("하루 빠지면 끊긴다", () => {
    expect(streakDays(["2026-12-16", "2026-12-18"], "2026-12-19")).toBe(1);
    expect(streakDays([], "2026-12-19")).toBe(0);
  });

  it("달이 바뀌어도 이어진다", () => {
    expect(streakDays(["2026-11-30", "2026-12-01"], "2026-12-01")).toBe(2);
  });
});

describe("routineAward", () => {
  it("하루 상한까지만 준다(내 루틴을 여러 개 돌려 쌓는 것 방지)", () => {
    expect(routineAward(0)).toBe(ROUTINE_POINTS);
    expect(routineAward(DAILY_ROUTINE_AWARD_CAP - 1)).toBe(ROUTINE_POINTS);
    expect(routineAward(DAILY_ROUTINE_AWARD_CAP)).toBe(0);
  });

  it("이벤트 배수를 곱하되 1~5 로 자른다", () => {
    expect(routineAward(0, 2)).toBe(ROUTINE_POINTS * 2);
    expect(routineAward(0, 9)).toBe(ROUTINE_POINTS * 5);
    expect(routineAward(0, 0)).toBe(ROUTINE_POINTS);
    expect(routineAward(0, 1.5)).toBe(ROUTINE_POINTS);
  });
});

describe("streakBonus", () => {
  it("7일째마다 한 번", () => {
    expect(streakBonus(7)).toBe(200);
    expect(streakBonus(14)).toBe(200);
    expect(streakBonus(6)).toBe(0);
    expect(streakBonus(0)).toBe(0);
  });

  it("다음 보너스까지 남은 날", () => {
    expect(daysToNextBonus(0)).toBe(7);
    expect(daysToNextBonus(5)).toBe(2);
    expect(daysToNextBonus(7)).toBe(7);
  });
});

describe("checkSpend", () => {
  it("없으면 0, 정상 값은 그대로", () => {
    expect(checkSpend(undefined, 500, 10000)).toBe(0);
    expect(checkSpend(300, 500, 10000)).toBe(300);
  });

  it("잔액·쓸 수 있는 금액을 넘거나 정수가 아니면 거부한다(조용히 줄이지 않는다)", () => {
    expect(typeof checkSpend(600, 500, 10000)).toBe("string");
    expect(typeof checkSpend(500, 500, 400)).toBe("string");
    expect(typeof checkSpend(10.5, 500, 10000)).toBe("string");
    expect(typeof checkSpend(-1, 500, 10000)).toBe("string");
    expect(typeof checkSpend("100", 500, 10000)).toBe("string");
  });
});

describe("eventPrice", () => {
  it("할인 후 10원 단위로 내린다", () => {
    expect(eventPrice(20900, 20)).toBe(16720);
    expect(eventPrice(17900, 15)).toBe(15210);
  });

  it("할인율이 이상하면 정가", () => {
    expect(eventPrice(10000, 0)).toBe(10000);
    expect(eventPrice(10000, 100)).toBe(10000);
    expect(eventPrice(10000, 12.5)).toBe(10000);
  });
});

describe("isEventOpen", () => {
  const now = new Date("2026-12-19T00:00:00Z");
  it("기간 안에서만 열린다", () => {
    expect(
      isEventOpen(new Date("2026-12-01"), new Date("2027-01-31"), now),
    ).toBe(true);
    expect(isEventOpen(new Date("2026-12-20"), null, now)).toBe(false);
    expect(isEventOpen(null, new Date("2026-12-18"), now)).toBe(false);
    expect(isEventOpen(null, null, now)).toBe(true);
  });
});

describe("eventSpendable", () => {
  it("이벤트가로 담은 줄만 더한다. 일반 상품에는 포인트를 쓰지 않는다", () => {
    expect(
      eventSpendable([
        { price: 10320, qty: 2, event: "EVT1W1NT" },
        { price: 12900, qty: 1 },
        { price: 16720, qty: 1, event: null },
      ]),
    ).toBe(20640);
    expect(eventSpendable([{ price: 12900, qty: 1 }])).toBe(0);
  });
});
