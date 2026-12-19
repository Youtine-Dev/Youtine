import { describe, expect, it } from "vitest";

import type { Medication } from "@/api/meds";
import type { RoutineStep } from "@/types/skincare";

import {
  completedStepIds,
  localToday,
  medsFor,
  runSteps,
  withMedSteps,
} from "./insert";

const step = (id: string, routineName: string): RoutineStep => ({
  id,
  routineName,
  estimatedTime: 30,
  usingProduct: [],
  howToUse: [],
  tips: [],
  warning: [],
});

const med = (id: string, patch: Partial<Medication> = {}): Medication => ({
  id,
  conditionName: null,
  drugName: `약${id}`,
  rxOtc: "unknown",
  itemSeq: null,
  ingredients: [],
  useAm: true,
  usePm: true,
  position: "last",
  instructions: null,
  startDate: null,
  endDate: null,
  active: true,
  ...patch,
});

const AM = [
  step("a", "1차 클렌징(오일)"),
  step("b", "폼클렌징"),
  step("c", "토너"),
  step("d", "수분크림"),
  step("e", "선크림"),
];

const ids = (steps: { id: string }[]) => steps.map((s) => s.id);

describe("withMedSteps", () => {
  it("세안 직후 — 이중 세안이 다 끝난 뒤에 넣는다", () => {
    const merged = withMedSteps(AM, [med("1", { position: "after_cleanse" })]);
    expect(ids(merged)).toEqual(["a", "b", "med:1", "c", "d", "e"]);
  });

  it("보습 전 — 선크림·클렌징크림의 '크림'은 보습으로 보지 않는다", () => {
    const steps = [
      step("a", "클렌징크림"),
      step("b", "토너"),
      step("c", "선크림"),
      step("d", "로션"),
    ];
    const merged = withMedSteps(steps, [
      med("1", { position: "before_moisturize" }),
    ]);
    expect(ids(merged)).toEqual(["a", "b", "c", "med:1", "d"]);
  });

  it("자리를 못 찾으면 마지막, 같은 자리는 등록순", () => {
    const steps = [step("a", "토너"), step("b", "세럼")];
    const merged = withMedSteps(steps, [
      med("1", { position: "after_cleanse" }),
      med("2", { position: "before_moisturize" }),
      med("3"),
    ]);
    expect(ids(merged)).toEqual(["a", "b", "med:1", "med:2", "med:3"]);
  });

  // 선크림은 맨 위 층 — 그 위에 약을 바르면 둘 다 제대로 못 한다(P4 검토)
  it("마지막·자리 못 찾음은 선크림 앞", () => {
    expect(ids(withMedSteps(AM, [med("1")]))).toEqual([
      "a",
      "b",
      "c",
      "d",
      "med:1",
      "e",
    ]);
    const noCleanse = [step("a", "토너"), step("b", "선크림 SPF50")];
    expect(
      ids(withMedSteps(noCleanse, [med("1", { position: "after_cleanse" })])),
    ).toEqual(["a", "med:1", "b"]);
  });

  it("약 단계는 이름·의사 지침만 들고 루틴 단계를 바꾸지 않는다", () => {
    const pm = AM.slice(0, 4);
    const merged = withMedSteps(pm, [med("1", { instructions: "얇게" })]);
    const added = merged.at(-1);
    expect(added?.usingProduct).toEqual(["약1"]);
    expect(added?.med?.instructions).toBe("얇게");
    expect(added?.howToUse).toEqual([]);
    expect(merged.slice(0, pm.length)).toEqual(pm);
  });
});

describe("medsFor", () => {
  it("시간대·켜짐·기간(양 끝 포함)으로 거른다", () => {
    const meds = [
      med("am", { usePm: false }),
      med("pm", { useAm: false }),
      med("off", { active: false }),
      med("starts", { startDate: "2026-11-18" }),
      med("later", { startDate: "2026-11-19" }),
      med("ends", { endDate: "2026-11-18" }),
      med("ended", { endDate: "2026-11-17" }),
    ];
    expect(ids(medsFor(meds, "am", "2026-11-18"))).toEqual([
      "am",
      "starts",
      "ends",
    ]);
    expect(ids(medsFor(meds, "pm", "2026-11-18"))).toEqual([
      "pm",
      "starts",
      "ends",
    ]);
  });

  it("오늘은 기기 시간대의 YYYY-MM-DD", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});

describe("completedStepIds — 진행 표기엔 약이 있어도 기록엔 빠진다", () => {
  it("약 단계를 넣은 목록에서도 루틴 단계만 기록한다", () => {
    const merged = withMedSteps(AM, [
      med("1", { position: "after_cleanse" }),
      med("2"),
    ]);
    expect(merged).toHaveLength(AM.length + 2);
    expect(completedStepIds(merged, new Set())).toEqual(ids(AM));
  });

  it("건너뛴 단계도 뺀다(약 단계를 건너뛰어도 루틴 기록은 그대로)", () => {
    const merged = withMedSteps(AM, [med("1")]);
    expect(completedStepIds(merged, new Set(["c", "med:1"]))).toEqual([
      "a",
      "b",
      "d",
      "e",
    ]);
  });
});

// 화면마다 단계 번호가 같아야 한다. 진행 중이면 그 회차에 고정한 약을 쓴다(2026-12-02)
describe("runSteps", () => {
  const routine = { steps: AM.slice(0, 4), time: "am" as const };

  it("고정한 약이 없으면 오늘 약(시간대·기간으로 거른 것)", () => {
    const steps = runSteps(
      routine,
      [med("1"), med("2", { useAm: false })],
      "2026-12-02",
    );
    expect(ids(steps)).toEqual(["a", "b", "c", "d", "med:1"]);
  });

  it("고정한 약이 있으면 오늘 목록이 바뀌어도 그것을 쓴다", () => {
    const steps = runSteps(routine, [med("1"), med("3")], "2026-12-02", [
      med("2"),
    ]);
    expect(ids(steps)).toEqual(["a", "b", "c", "d", "med:2"]);
  });
});
