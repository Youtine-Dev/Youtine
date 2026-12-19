import { describe, expect, it } from "vitest";

import {
  ANGRY_TAPS,
  ANGRY_WINDOW_MS,
  catLine,
  dirtLevel,
  isNight,
  lastWashedAt,
  NIGHT_DIRTY_LINES,
  NIGHT_LINES,
  recentTaps,
} from "./catMood";

const HOUR = 3_600_000;
const washed = Date.parse("2026-11-11T09:00:00Z");

describe("dirtLevel — 4시간마다 한 단계", () => {
  it.each([
    [0, 0],
    [3.99, 0],
    [4, 1],
    [8, 2],
    [12, 3],
    [16, 4],
    [72, 4], // 최대에서 멈춘다
  ])("%s시간 → %s단계", (hours, level) => {
    expect(dirtLevel(washed, washed + hours * HOUR)).toBe(level);
  });

  it("기록이 없으면 깨끗하다", () => {
    expect(dirtLevel(null, washed)).toBe(0);
  });

  it("기기 시계가 기록보다 이르면 깨끗하다(음수 단계 없음)", () => {
    expect(dirtLevel(washed, washed - HOUR)).toBe(0);
  });
});

describe("lastWashedAt", () => {
  it("가장 늦게 끝난 기록, 깨진 시각은 건너뛴다", () => {
    expect(
      lastWashedAt([
        { finishedAt: "2026-11-11T01:00:00Z" },
        { finishedAt: "깨짐" },
        { finishedAt: "2026-11-11T09:00:00Z" },
      ]),
    ).toBe(washed);
    expect(lastWashedAt([])).toBeNull();
  });
});

describe("recentTaps — 연타 판정", () => {
  it("창 안에서 ANGRY_TAPS 번 누르면 화낼 때다", () => {
    let taps: number[] = [];
    for (let i = 0; i < ANGRY_TAPS; i += 1) taps = recentTaps(taps, i * 300);
    expect(taps.length).toBeGreaterThanOrEqual(ANGRY_TAPS);
  });

  it("천천히 누르면 창 밖 터치가 빠져 화내지 않는다", () => {
    let taps: number[] = [];
    for (let i = 0; i < ANGRY_TAPS * 2; i += 1) {
      taps = recentTaps(taps, i * ANGRY_WINDOW_MS);
    }
    expect(taps).toHaveLength(1);
  });
});

describe("catLine — 밤에는 잘 시간 멘트", () => {
  const base = {
    level: 0,
    tapIndex: 0,
    angry: false,
    unknownRuns: false,
    dirtLines: ["낮0", "낮1", "낮2", "낮3", "낮4"],
    angryLine: "화남",
  };

  it.each([
    [21, false],
    [22, true],
    [2, true],
    [5, true],
    [6, false],
  ])("%s시 → 밤 %s", (hour, night) => {
    expect(isNight(hour)).toBe(night);
  });

  it("밤 + 깨끗하면 잘 시간 멘트를 터치마다 돌려 쓴다", () => {
    const first = catLine({ ...base, hour: 23, tapIndex: 0 });
    const second = catLine({ ...base, hour: 23, tapIndex: 1 });
    expect(NIGHT_LINES).toContain(first);
    expect(second).not.toBe(first);
  });

  it("밤 + 더러우면 씻고 자라고 한다", () => {
    expect(NIGHT_DIRTY_LINES).toContain(
      catLine({ ...base, hour: 1, level: 3 }),
    );
  });

  it("낮엔 단계 멘트, 화남이 무엇보다 먼저", () => {
    expect(catLine({ ...base, hour: 14, level: 2 })).toBe("낮2");
    expect(catLine({ ...base, hour: 23, angry: true })).toBe("화남");
  });
});
