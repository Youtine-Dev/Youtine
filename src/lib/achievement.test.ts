import { describe, expect, it } from "vitest";

import { routineGrass, weeklyAchievement } from "./achievement";
import type { Routine, RoutineRun } from "@/types/skincare";

/**
 * 이 파일이 지키는 것은 "계산이 맞는가"보다 **과거에 실제로 났던 사고가 다시 나지 않는가**다.
 * 각 테스트 이름 뒤의 괄호가 그 사고 번호다.
 */

/**
 * 단계 n개짜리 루틴 하나. 분모(예정 단계 수) 계산의 입력이다. 기본은 기본 세트다.
 * `createdAt` 을 안 주면 시드처럼 처음부터 있던 루틴이다.
 */
function routine(
  id: string,
  stepCount: number,
  condition = "",
  createdAt?: Date,
): Routine {
  return {
    id,
    createdAt: createdAt?.toISOString(),
    name: `${id} 루틴`,
    condition,
    time: "am",
    summary: "",
    steps: Array.from({ length: stepCount }, (_, i) => ({
      id: `${id}-s${i}`,
      routineName: `단계 ${i}`,
      estimatedTime: 60,
      usingProduct: [],
      howToUse: [],
      tips: [],
      warning: [],
    })),
  };
}

function run(routineId: string, finishedAt: Date, steps: number): RoutineRun {
  return {
    id: `run-${finishedAt.getTime()}-${routineId}`,
    routineId,
    startedAt: finishedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    completedStepIds: Array.from(
      { length: steps },
      (_, i) => `${routineId}-s${i}`,
    ),
  };
}

// 2026-08-19 는 수요일 — 주(월요일 시작)의 3일째다.
const WEDNESDAY = new Date(2026, 7, 19, 21, 0, 0);
const MONDAY = new Date(2026, 7, 17, 8, 0, 0);
const TUESDAY = new Date(2026, 7, 18, 8, 0, 0);

describe("weeklyAchievement", () => {
  it("분모는 주 전체가 아니라 경과 일수로 센다 (m7: 주 초 허위 하락)", () => {
    // 수요일이므로 월·화·수 3일치만 예정으로 잡혀야 한다. 7일치로 잡으면
    // 아직 오지 않은 목~일을 미완료로 세어 주 초마다 달성률이 거짓으로 낮아진다.
    const result = weeklyAchievement(
      [run("r1", MONDAY, 4)],
      [routine("r1", 4)],
      WEDNESDAY,
    );
    expect(result.planned).toBe(12); // 4단계 × 3일
    expect(result.percent).toBe(33); // 4/12
  });

  it("지난주 기록이 없으면 delta 를 0 이 아니라 null 로 둔다", () => {
    // 0 으로 채우면 "변화 없음"이라는 거짓말이 된다 — 화면이 '기록 없음'과 구분해야 한다.
    const result = weeklyAchievement(
      [run("r1", MONDAY, 4)],
      [routine("r1", 4)],
      WEDNESDAY,
    );
    expect(result.delta).toBeNull();
  });

  it("지난주 기록이 있으면 %p 차이를 낸다", () => {
    const lastWeek = new Date(2026, 7, 12, 9, 0, 0); // 지난주 수요일
    const lastThursday = new Date(2026, 7, 13, 9, 0, 0);
    // 1회분은 단계 수(4)를 넘지 않으므로 지난주 7단계는 이틀에 나눠 둔다.
    const result = weeklyAchievement(
      [
        run("r1", MONDAY, 3),
        run("r1", lastWeek, 4),
        run("r1", lastThursday, 3),
      ],
      [routine("r1", 4)],
      WEDNESDAY,
    );
    // 이번주 3/12 = 25%, 지난주는 분모가 7일 전체라 7/28 = 25%
    expect(result.percent).toBe(25);
    expect(result.delta).toBe(0);
  });

  it("삭제된 루틴의 고아 기록은 분자에서 뺀다 (N3: 안 한 루틴이 100% 로 보이던 문제)", () => {
    // '내 루틴'만 수행하고 그 루틴을 지우면, 남은 '기본' 루틴 기준으로
    // 100% 가 되던 사고. 분모가 현재 루틴 기준이므로 분자도 현재 루틴만 센다.
    const result = weeklyAchievement(
      [run("삭제된-루틴", MONDAY, 4)],
      [routine("남은-루틴", 4)],
      WEDNESDAY,
    );
    expect(result.done).toBe(0);
    expect(result.hasRuns).toBe(false);
  });

  it("내 루틴 세트 수행이 분자에 더해져도 100% 를 넘지 않는다 (Q1)", () => {
    // 기본 4단계를 월~수 매일 + 내 루틴 4단계도 매일 → 분자 24 / 분모 12(기본만).
    const days = [MONDAY, TUESDAY, WEDNESDAY];
    const result = weeklyAchievement(
      days.flatMap((day) => [run("r1", day, 4), run("f1", day, 4)]),
      [routine("r1", 4), routine("f1", 4, "고민 집중")],
      WEDNESDAY,
    );
    expect(result.planned).toBe(12);
    expect(result.percent).toBe(100);
  });

  it("내 루틴 세트가 있어도 기본 루틴을 매일 다 하면 100% 다 (M8: 약 50% 에서 멈추던 문제)", () => {
    // 프로브 실측 재현: 기본 아침·저녁 + 내 루틴 아침·저녁, 기본만 매일 수행.
    // 예전에는 내 루틴 세트까지 매일 예정으로 쳐서 18/36 = 50% 였다.
    const days = [MONDAY, TUESDAY, WEDNESDAY];
    const result = weeklyAchievement(
      days.flatMap((day) => [run("am", day, 3), run("pm", day, 3)]),
      [
        routine("am", 3),
        routine("pm", 3),
        routine("f-am", 3, "고민 집중"),
        routine("f-pm", 3, "고민 집중"),
      ],
      WEDNESDAY,
    );
    expect(result.planned).toBe(18); // 기본 6단계 × 3일
    expect(result.percent).toBe(100);
  });

  it("공유로 담은 '따라 하는 루틴'·여러 내 루틴 세트도 분모에서 빠진다 (사용자 결정 2026-12-02)", () => {
    const days = [MONDAY, TUESDAY, WEDNESDAY];
    const result = weeklyAchievement(
      days.flatMap((day) => [run("am", day, 3), run("pm", day, 3)]),
      [
        routine("am", 3),
        routine("pm", 3),
        routine("shared", 5, "따라 하기:7K3P9QXM"),
        // 내 루틴은 개수 제한이 없다. 세트가 늘어도 분모(기본 세트)는 그대로
        routine("mine-1", 4, "내 루틴:7K3P9QXM"),
        routine("mine-2", 4, "내 루틴:AB12CD34"),
      ],
      WEDNESDAY,
    );
    expect(result.planned).toBe(18);
    expect(result.percent).toBe(100);
  });

  it("같은 루틴을 하루 두 번 해도 1회분만 센다 (M8: 안 한 날을 메우던 문제)", () => {
    // 월요일에 두 번, 화·수는 안 함 → 4/12 = 33%. 예전에는 8/12 = 67% 였다.
    const result = weeklyAchievement(
      [run("r1", MONDAY, 4), run("r1", new Date(2026, 7, 17, 21, 0, 0), 4)],
      [routine("r1", 4)],
      WEDNESDAY,
    );
    expect(result.done).toBe(4);
    expect(result.percent).toBe(33);
  });

  it("1회분은 루틴의 현재 단계 수를 넘지 않는다", () => {
    const result = weeklyAchievement(
      [run("r1", MONDAY, 40)],
      [routine("r1", 4)],
      WEDNESDAY,
    );
    expect(result.done).toBe(4);
  });

  it("지난주 델타도 같은 규칙(기본 세트 분모·하루 1회분)으로 센다", () => {
    const lastMonday = new Date(2026, 7, 10, 8, 0, 0);
    const result = weeklyAchievement(
      [
        run("r1", MONDAY, 4),
        // 지난주 월요일에 기본 두 번 + 내 루틴 한 번 → 기본 4 + 내 루틴 4 = 8 / 28
        run("r1", lastMonday, 4),
        run("r1", new Date(2026, 7, 10, 21, 0, 0), 4),
        run("f1", lastMonday, 4),
      ],
      [routine("r1", 4), routine("f1", 4, "고민 집중")],
      WEDNESDAY,
    );
    expect(result.percent).toBe(33); // 4/12
    expect(result.delta).toBe(33 - 29); // 지난주 8/28 = 29%
  });

  it("기본 세트가 없으면 가장 최근 세트 하나로 센다. 내 루틴이 쌓여도 분모가 불지 않는다 (2026-12-02)", () => {
    // 서버 순서(오래된 순): 옛 세트 → 새 세트. 새 세트(4단계)를 월~수 매일 → 12/12.
    const result = weeklyAchievement(
      [MONDAY, TUESDAY, WEDNESDAY].map((day) => run("new", day, 4)),
      [
        routine("old", 4, "내 루틴:OLD00001"),
        routine("new", 4, "내 루틴:NEW00001"),
      ],
      WEDNESDAY,
    );
    expect(result.planned).toBe(12);
    expect(result.percent).toBe(100);
  });

  it("기본 세트가 없을 때 새 세트를 만들어도 지난 날 분모는 남는다. 100%로 뛰지 않는다 (2026-12-04 리뷰)", () => {
    // 옛 내 루틴(4단계, 2주 전)을 월·화에 2단계씩. 수요일에 새 세트(4단계)를 만들고 아무것도 안 했다.
    // 새 세트 생성일부터 세면 분모 4 · 분자 4 → 100%. 처음부터 세면 4 × 3일 = 12 → 33%.
    const twoWeeksAgo = new Date(2026, 7, 3, 9, 0, 0);
    const runs = [run("old", MONDAY, 2), run("old", TUESDAY, 2)];
    const routines = [
      routine("old", 4, "내 루틴:OLD00001", twoWeeksAgo),
      routine("new", 4, "내 루틴:NEW00001", new Date(2026, 7, 19, 9, 0, 0)),
    ];
    const result = weeklyAchievement(runs, routines, WEDNESDAY);
    expect(result.planned).toBe(12);
    expect(result.percent).toBe(33);
    // 잔디도 같은 분모: 월요일 2/4 = 2단계(예정 0 이면 4단계로 보였다)
    expect(routineGrass(runs, routines, WEDNESDAY, 1)[0][0].level).toBe(2);
  });

  it("기본 세트가 없을 때 받은 루틴을 담아도 기준은 내 루틴 세트다 (사용자 결정 Q3)", () => {
    // 서버 순서: 내 루틴 → 방금 담은 받은 루틴. 내 루틴(4단계)을 월~수 매일 → 12/12.
    const result = weeklyAchievement(
      [MONDAY, TUESDAY, WEDNESDAY].map((day) => run("mine", day, 4)),
      [
        routine("mine", 4, "내 루틴:M1NE0001"),
        routine("shared", 5, "따라 하기:7K3P9QXM"),
      ],
      WEDNESDAY,
    );
    expect(result.planned).toBe(12);
    expect(result.percent).toBe(100);
  });

  it("받은 루틴만 있으면 그것으로 분모를 센다 (분모 0 → '루틴 없음' 거짓 안내 방지)", () => {
    const result = weeklyAchievement(
      [run("shared", MONDAY, 5)],
      [routine("shared", 5, "따라 하기:7K3P9QXM")],
      WEDNESDAY,
    );
    expect(result.planned).toBe(15);
    expect(result.percent).toBe(33);
  });

  it("기본 세트가 없으면 있는 세트로 분모를 센다 (분모 0 → '루틴 없음' 거짓 안내 방지)", () => {
    const result = weeklyAchievement(
      [run("f1", MONDAY, 4)],
      [routine("f1", 4, "고민 집중")],
      WEDNESDAY,
    );
    expect(result.planned).toBe(12);
    expect(result.percent).toBe(33);
  });

  it("루틴이 하나도 없으면 percent 는 0 이 아니라 null 이다", () => {
    // 분모 0 은 "0% 달성"이 아니라 "계산 불가"다. 근거 없는 숫자를 띄우지 않는다.
    const result = weeklyAchievement([], [], WEDNESDAY);
    expect(result.percent).toBeNull();
    expect(result.delta).toBeNull();
  });

  it("finishedAt 이 깨진 기록은 세지 않는다", () => {
    const broken: RoutineRun = {
      ...run("r1", MONDAY, 4),
      finishedAt: "언젠가",
    };
    const result = weeklyAchievement([broken], [routine("r1", 4)], WEDNESDAY);
    expect(result.done).toBe(0);
  });

  it("주중에 만든 루틴은 생성일부터 센다 — 목요일 생성·당일 전부 수행 → 100% (r4 m1)", () => {
    // 2026-08-20 목요일 아침에 만들고 저녁에 다 했다. 월~수까지 예정으로 치면 25% 였다.
    const thursday = new Date(2026, 7, 20, 22, 0, 0);
    const result = weeklyAchievement(
      [run("r1", new Date(2026, 7, 20, 21, 0, 0), 4)],
      [routine("r1", 4, "", new Date(2026, 7, 20, 9, 0, 0))],
      thursday,
    );
    expect(result.planned).toBe(4);
    expect(result.percent).toBe(100);
    expect(result.delta).toBeNull(); // 지난주엔 루틴이 없었다
  });

  it("생성 주의 다음 주 delta 는 지난주 생성 이후 일수로 센다 (r4 m1: 허위 +86%p)", () => {
    // 지난주 목요일(8/13) 생성 → 목~일 4일 전부 수행 = 16/16. 7일 분모면 16/28 = 57% 였다.
    const lastWeekDays = [13, 14, 15, 16].map(
      (date) => new Date(2026, 7, date, 21, 0, 0),
    );
    const result = weeklyAchievement(
      [
        ...lastWeekDays.map((day) => run("r1", day, 4)),
        ...[MONDAY, TUESDAY, WEDNESDAY].map((day) => run("r1", day, 4)),
      ],
      [routine("r1", 4, "", new Date(2026, 7, 13, 9, 0, 0))],
      WEDNESDAY,
    );
    expect(result.percent).toBe(100);
    expect(result.delta).toBe(0);
  });

  it("생성일이 첫 수행보다 늦으면 첫 수행일부터 센다 (편집이 created_at 을 리셋하던 옛 데이터)", () => {
    // 월요일에 수행한 루틴의 created_at 이 수요일(편집 시각)로 남아 있다 → 월~수 3일이 분모.
    const result = weeklyAchievement(
      [run("r1", MONDAY, 4)],
      [routine("r1", 4, "", new Date(2026, 7, 19, 9, 0, 0))],
      WEDNESDAY,
    );
    expect(result.planned).toBe(12);
    expect(result.percent).toBe(33);
  });

  it("생성일이 기기 기준 내일로 보여도 오늘은 예정으로 센다 (분모 0 → '루틴 없음' 방지)", () => {
    const result = weeklyAchievement(
      [],
      [routine("r1", 4, "", new Date(2026, 7, 20, 0, 5, 0))],
      WEDNESDAY,
    );
    expect(result.planned).toBe(4);
    expect(result.percent).toBe(0);
  });
});

describe("routineGrass — 잔디(요청 16)", () => {
  const grass = (runs: RoutineRun[], routines: Routine[], weeks = 2) =>
    routineGrass(runs, routines, WEDNESDAY, weeks);

  it("열은 월요일 시작 7칸, 마지막 열이 이번 주이고 오늘 뒤는 그리지 않는다", () => {
    const columns = grass([], [routine("a", 2)]);
    expect(columns).toHaveLength(2);
    const thisWeek = columns[1];
    expect(new Date(thisWeek[0].day).getDay()).toBe(1); // 월요일
    expect(thisWeek[2].isToday).toBe(true); // 수요일
    expect(thisWeek[3].level).toBeNull(); // 목요일 — 아직 안 옴
    expect(thisWeek[1].level).toBe(0); // 화요일 — 안 함
  });

  it("진하기 = 그날 완료 ÷ 예정 — 반쯤 하면 2단계, 다 하면 4단계", () => {
    const columns = grass(
      [run("a", MONDAY, 1), run("a", TUESDAY, 2)],
      [routine("a", 2)],
    );
    expect(columns[1][0]).toMatchObject({ level: 2, percent: 50 });
    expect(columns[1][1]).toMatchObject({ level: 4, percent: 100 });
  });

  it("주간 달성률과 같은 기준 — 같은 날 두 번 해도 한 번으로 센다", () => {
    const columns = grass(
      [run("a", MONDAY, 1), run("a", new Date(2026, 7, 17, 20), 1)],
      [routine("a", 2)],
    );
    expect(columns[1][0].percent).toBe(50);
  });

  it("예정이 없던 날(생성 전)에 한 기록도 칸에 남는다", () => {
    const created = new Date(2026, 7, 19, 9);
    const columns = grass(
      [run("a", MONDAY, 1)],
      [routine("a", 2, "", created)],
    );
    // 첫 수행일이 생성일보다 이르면 그날부터 예정으로 본다(주간과 같은 규칙)
    expect(columns[1][0].level).toBeGreaterThan(0);
  });
});
