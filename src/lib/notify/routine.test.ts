import { describe, expect, it } from "vitest";

import {
  dueRoutineSlots,
  localClock,
  NIGHT_ROUTINE_LINES,
  predictNotifyMinute,
  refillNotice,
  routineNotice,
  type RunLike,
} from "./routine";

const SEOUL = "Asia/Seoul";

/** 서울 로컬 시각 → Date. 서울은 UTC+9 고정(서머타임 없음). */
function seoul(day: string, hhmm: string): Date {
  return new Date(`${day}T${hhmm}:00+09:00`);
}

/** 지난 n일 같은 로컬 시각의 기록. */
function runsAt(
  hhmms: string[],
  slot: RunLike["slot"],
  lastDay = 17,
): RunLike[] {
  return hhmms.map((hhmm, index) => ({
    startedAt: seoul(
      `2026-11-${String(lastDay - index).padStart(2, "0")}`,
      hhmm,
    ),
    slot,
  }));
}

describe("localClock", () => {
  it("하루 경계는 04시 — 00:10 은 전날, 04:00 은 그날 0분", () => {
    expect(localClock(seoul("2026-11-18", "00:10"), SEOUL)).toEqual({
      day: "2026-11-17",
      minute: 20 * 60 + 10,
      hour: 0,
    });
    expect(localClock(seoul("2026-11-18", "04:00"), SEOUL)).toEqual({
      day: "2026-11-18",
      minute: 0,
      hour: 4,
    });
  });

  it("같은 순간이라도 시간대마다 다르다", () => {
    const at = new Date("2026-11-18T13:00:00Z");
    expect(localClock(at, SEOUL).hour).toBe(22);
    expect(localClock(at, "America/New_York").hour).toBe(8);
  });
});

describe("predictNotifyMinute", () => {
  it("3번 미만이면 없음", () => {
    expect(predictNotifyMinute([])).toBeNull();
    expect(predictNotifyMinute([100, 110])).toBeNull();
  });

  it("중앙값 10분 전 — 튀는 하루에 끌려가지 않는다", () => {
    expect(predictNotifyMinute([300, 310, 900])).toBe(300);
    // 짝수 개면 가운데 둘의 평균
    expect(predictNotifyMinute([300, 310, 320, 330])).toBe(305);
  });

  it("경계 바로 뒤(04:05)면 음수 대신 0", () => {
    expect(predictNotifyMinute([5, 5, 5])).toBe(0);
  });
});

describe("dueRoutineSlots", () => {
  const amRuns = runsAt(["07:30", "07:40", "07:35"], "am");

  it("중앙값(07:35)−10분 = 07:25 부터 평소 시각 전까지만", () => {
    const at = (hhmm: string) =>
      dueRoutineSlots({
        runs: amRuns,
        now: seoul("2026-11-18", hhmm),
        tz: SEOUL,
      });
    expect(at("07:24")).toEqual([]);
    expect(at("07:25")).toEqual(["am"]);
    expect(at("07:34")).toEqual(["am"]);
    expect(at("07:35")).toEqual([]);
  });

  it("기록 3번 미만이면 없음", () => {
    expect(
      dueRoutineSlots({
        runs: amRuns.slice(0, 2),
        now: seoul("2026-11-18", "07:25"),
        tz: SEOUL,
      }),
    ).toEqual([]);
  });

  it("오늘 그 시간대를 이미 했으면 생략", () => {
    const done = [
      ...amRuns,
      { startedAt: seoul("2026-11-18", "06:50"), slot: "am" as const },
    ];
    expect(
      dueRoutineSlots({
        runs: done,
        now: seoul("2026-11-18", "07:25"),
        tz: SEOUL,
      }),
    ).toEqual([]);
  });

  it("자정 경계 — 23:50·00:10 기록의 저녁 알림은 23:50 근처, 00:05 에 한 건 그날 저녁으로 친다", () => {
    // 11/17 23:50, 11/16 밤 00:10(=11/17 00:10), 11/15 23:55 …
    const pm: RunLike[] = [
      { startedAt: seoul("2026-11-17", "23:50"), slot: "pm" },
      { startedAt: seoul("2026-11-17", "00:10"), slot: "pm" },
      { startedAt: seoul("2026-11-15", "23:55"), slot: "pm" },
    ];
    // 중앙값 23:55 → 23:45
    expect(
      dueRoutineSlots({
        runs: pm,
        now: seoul("2026-11-18", "23:45"),
        tz: SEOUL,
      }),
    ).toEqual(["pm"]);
    // 11/19 00:05 에 한 건 11/18 저녁 몫이다 — 달력대로 11/19 로 치면 11/19 저녁 알림이 "이미 함"으로 빠진다.
    const doneAfterMidnight = [
      ...pm,
      { startedAt: seoul("2026-11-19", "00:05"), slot: "pm" as const },
    ];
    // 기록 4개 중앙값 (23:55+00:05)/2 = 00:00 → 23:50
    expect(
      dueRoutineSlots({
        runs: doneAfterMidnight,
        now: seoul("2026-11-19", "23:50"),
        tz: SEOUL,
      }),
    ).toEqual(["pm"]);
  });

  it("중앙값이 자정 직후(00:05)면 알림은 전날 달력 23:55", () => {
    const pm = runsAt(["00:05", "00:05", "00:05"], "pm", 18);
    // 11/16·17·18 의 00:05 = 각각 전날 저녁 몫. 11/18 저녁 몫 알림은 11/18 23:55.
    expect(
      dueRoutineSlots({
        runs: pm,
        now: seoul("2026-11-18", "23:55"),
        tz: SEOUL,
      }),
    ).toEqual(["pm"]);
  });

  it("시간대는 사용자 tz 로 읽는다", () => {
    // UTC 12:30 = 뉴욕 07:30(아침) = 서울 21:30(저녁). 시간대 모르는 기록이라 로컬 시로 가른다.
    const runs = [16, 15, 14].map((d) => ({
      startedAt: new Date(`2026-11-${d}T12:30:00Z`),
      slot: null,
    }));
    const now = new Date("2026-11-17T12:20:00Z");
    expect(dueRoutineSlots({ runs, now, tz: "America/New_York" })).toEqual([
      "am",
    ]);
    expect(dueRoutineSlots({ runs, now, tz: SEOUL })).toEqual(["pm"]);
  });

  it("시간대 모르는 기록(지운 루틴)은 15시 전이면 아침", () => {
    const orphan = runsAt(["08:00", "08:00", "08:00"], null);
    expect(
      dueRoutineSlots({
        runs: orphan,
        now: seoul("2026-11-18", "07:55"),
        tz: SEOUL,
      }),
    ).toEqual(["am"]);
  });
});

describe("알림 문구·dedupe 키", () => {
  it("dedupe 키 = 종류:시간대·제품:04시 경계 날짜", () => {
    const clock = localClock(seoul("2026-11-19", "00:30"), SEOUL);
    expect(routineNotice("pm", clock).dedupeKey).toBe("routine:pm:2026-11-18");
    expect(
      refillNotice(
        {
          productId: "p-1",
          productName: "토너",
          ratio: 0.1,
          daysLeft: 5,
          inStore: true,
        },
        "2026-11-18",
      ).dedupeKey,
    ).toBe("refill:p-1:2026-11-18");
  });

  it("밤 저녁 알림은 잘 시간 멘트, 같은 날엔 같은 멘트", () => {
    const night = routineNotice(
      "pm",
      localClock(seoul("2026-11-18", "23:40"), SEOUL),
    );
    expect(NIGHT_ROUTINE_LINES).toContain(night.body);
    const again = routineNotice(
      "pm",
      localClock(seoul("2026-11-18", "23:49"), SEOUL),
    );
    expect(again.body).toBe(night.body);
    const nextDay = routineNotice(
      "pm",
      localClock(seoul("2026-11-19", "23:40"), SEOUL),
    );
    expect(nextDay.body).not.toBe(night.body);
  });

  it("초저녁 저녁 알림·새벽 아침 알림은 밤 멘트가 아니다", () => {
    const evening = routineNotice(
      "pm",
      localClock(seoul("2026-11-18", "21:00"), SEOUL),
    );
    expect(NIGHT_ROUTINE_LINES).not.toContain(evening.body);
    const dawn = routineNotice(
      "am",
      localClock(seoul("2026-11-18", "05:30"), SEOUL),
    );
    expect(NIGHT_ROUTINE_LINES).not.toContain(dawn.body);
  });

  it("긴 제품명은 제목 컬럼(120)에 맞게 줄인다", () => {
    const notice = refillNotice(
      {
        productId: "p",
        productName: "가".repeat(200),
        ratio: 0.1,
        daysLeft: null,
        inStore: true,
      },
      "2026-11-18",
    );
    expect(notice.title.length).toBeLessThanOrEqual(120);
    expect(notice.body).toContain("10%");
    expect(notice.link).toBe("/store/p");
  });

  it("추정이 바닥(0일·0%)이면 숫자를 말하지 않는다", () => {
    const at = (daysLeft: number | null, ratio: number) =>
      refillNotice(
        {
          productId: "p",
          productName: "클렌저",
          ratio,
          daysLeft,
          inStore: true,
        },
        "2026-11-18",
      ).body;
    expect(at(0, 0)).toBe("거의 바닥이에요. 상점에서 바로 다시 살 수 있어요");
    expect(at(0.3, 0.004)).not.toMatch(/0일|0%/);
    expect(at(0, 0.08)).toBe("8%쯤 남았어요. 상점에서 바로 다시 살 수 있어요");
    expect(at(3, 0.08)).toContain("3일쯤");
  });

  it("양이 적어 걸렸어도 7일 넘게 남았으면 날짜 대신 비율로 말한다", () => {
    const notice = (daysLeft: number | null, ratio: number) =>
      refillNotice(
        {
          productId: "p",
          productName: "클렌저",
          ratio,
          daysLeft,
          inStore: true,
        },
        "2026-11-18",
      );
    expect(notice(154, 0.12).body).toBe(
      "12%쯤 남았어요. 상점에서 바로 다시 살 수 있어요",
    );
    expect(notice(154, 0.12).title).toBe("클렌저 거의 다 썼어요");
    // 양은 넉넉한데 빨리 쓰는 중(7일 안)이면 날짜로 말하고 "거의 다 썼어요"라고 하지 않는다.
    expect(notice(5, 0.4).body).toContain("5일쯤");
    expect(notice(5, 0.4).title).toBe("클렌저 곧 떨어져요");
  });

  // 상점에 없는 제품은 상점 상세(막다른 길)로 보내지 않는다(상점 검토 확정)
  it("상점에서 안 파는 제품은 선반으로 보낸다", () => {
    const notice = refillNotice(
      {
        productId: "p",
        productName: "토너",
        ratio: 0.1,
        daysLeft: null,
        inStore: false,
      },
      "2026-11-18",
    );
    expect(notice.link).toBe("/scan?tab=shelf");
    expect(notice.body).not.toContain("상점");
  });
});
