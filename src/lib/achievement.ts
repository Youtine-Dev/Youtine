/**
 * 주간 루틴 달성률 (Q10).
 *
 * `SkinHealthCard` 는 원래 "피부 건강 점수"였지만 **산출 근거가 없었다.**
 * 그래서 이름과 내용을 맞춰 **수행 기록에서 계산되는 달성률**로 바꿨다.
 *
 *   달성률 = 이번 주 완료 단계 수 ÷ 이번 주 예정 단계 수(경과 일수 기준) × 100
 *   주간 변화 = 이번 주 − 지난주 (%p, 지난주는 7일 전체가 분모)
 *   예정은 루틴이 **생긴 날부터** 센다(4라운드 Q3) — 두 주 모두 생성 전 요일은 분모에서 뺀다.
 *
 * 예정은 **매일 하는 세트**(`dailySet`: 기본 루틴, 없으면 가장 최근 내 루틴 세트)만 매일 1회로 본다
 * (3라운드 M8·사용자 결정 Q1). 그 밖의 내 루틴 세트는
 * 상황별(생리 주기·환절기·여행) 선택 루틴이라 매일 예정으로 치면 기본 루틴을 매일
 * 다 해도 약 50%에서 멈췄다. 내 루틴 세트 수행은 분자에 더하되 100%에서 자른다.
 *
 * 순수 함수로 둔 이유: 홈과 프로필이 같은 숫자를 써야 하는데, 각자 계산하면
 * 두 화면이 다른 값을 보여 주는 사고가 난다. React 에 의존하지 않아 검증도 쉽다.
 */

import { isBasicRoutine, isFocusRoutine } from "@/app/routine/condition";
import type { Routine, RoutineRun } from "@/types/skincare";

export type Achievement = {
  /** 이번 주 완료 단계 수 */
  done: number;
  /** 이번 주 예정 단계 수 — 루틴별 (월요일·생성일 중 늦은 날 ~ 오늘) 일수 × 단계 수의 합 */
  planned: number;
  /** 0~100. 예정이 0이면 계산 불가라 null */
  percent: number | null;
  /** 지난주 대비 %p. 지난주 기록이 없으면 null (0으로 쓰면 "변화 없음"이라는 거짓말이 된다) */
  delta: number | null;
  /** 이번 주에 기록이 하나라도 있는가 — 첫 주 빈 상태 판단용 */
  hasRuns: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/** 이번 주 월요일 00:00. 한국에서 주는 월요일에 시작한다. */
function startOfWeek(now: Date): number {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // getDay(): 0=일요일 → 월요일 기준으로 옮기면 일요일은 6일 전이다.
  const offset = (date.getDay() + 6) % 7;
  return date.getTime() - offset * DAY_MS;
}

/** 그 시각이 속한 로컬 날짜의 00:00. 주 경계·"오늘 완료"와 같은 기기 로컬 기준이다. */
function localDay(at: number): number {
  const date = new Date(at);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

/**
 * 기간 안 완료 단계 수. **같은 루틴은 하루 1회분만** 센다 — 같은 날 두 번 하면
 * 다른 루틴을 안 한 날을 메워 달성률이 부풀었다(M8). 그날 가장 많이 한 1회를 쓰고,
 * 1회분은 그 루틴의 현재 단계 수를 넘지 않는다.
 * `stepsById` 에 없는 루틴(삭제돼 고아가 된 기록)은 세지 않는다.
 */
function countSteps(
  runs: readonly RoutineRun[],
  stepsById: ReadonlyMap<string, number>,
  from: number,
  to: number,
): number {
  const perRoutineDay = new Map<string, number>();
  for (const run of runs) {
    const finished = new Date(run.finishedAt);
    const at = finished.getTime();
    if (Number.isNaN(at) || at < from || at >= to) continue;
    const max = stepsById.get(run.routineId);
    if (max === undefined) continue;

    // 날짜는 로컬 기준 — 주 경계(startOfWeek)·"오늘 완료"와 같은 기준이다.
    const key = `${run.routineId} ${finished.toDateString()}`;
    const steps = Math.min(run.completedStepIds.length, max);
    perRoutineDay.set(key, Math.max(perRoutineDay.get(key) ?? 0, steps));
  }
  let sum = 0;
  for (const steps of perRoutineDay.values()) sum += steps;
  return sum;
}

/**
 * 매일 하는 세트: **기본 루틴**. 없으면 **가장 최근에 만든 내 루틴 세트 하나**, 그것도 없으면 가장 최근에 담은 루틴.
 * 주간 달성률·잔디의 분모와 홈 '다음 단계' 후보가 같은 세트를 쓴다(Q1).
 *
 * 전부로 넘기지 않는다. 내 루틴은 개수 제한이 없어(2026-12-02) 세트가 쌓일수록 분모가 커지고
 * (한 세트를 매일 다 해도 30% 안팎) 홈 제안이 끝나지 않는다. 비우지도 않는다. 분모 0 이면
 * 화면이 "아직 만든 루틴이 없어요"라고 거짓 안내한다.
 * 받은 루틴(따라 하기)은 내가 만든 루틴이 있으면 기준이 되지 않는다(사용자 결정 Q3: 분모 밖): 공유 루틴
 * 하나 담았다고 기준이 넘어가면 하던 루틴을 다 해도 홈이 '완료'를 안 띄웠다(2026-12-04 리뷰).
 * 서버가 오래된 순(created_at, 시간대)으로 주므로 마지막 루틴의 세트가 가장 최근 세트다.
 */
export function dailySet(routines: readonly Routine[]): readonly Routine[] {
  const basic = routines.filter((routine) => isBasicRoutine(routine.condition));
  if (basic.length > 0) return basic;
  const mine = routines.filter((routine) => isFocusRoutine(routine.condition));
  const pool = mine.length > 0 ? mine : routines;
  const newest = pool.at(-1)?.condition;
  return pool.filter((routine) => routine.condition === newest);
}

/**
 * 예정 단계 수 계산기 — 주간 달성률과 잔디가 **같은 분모**를 쓰게 한 곳에 둔다
 * (같은 기록을 두 카드가 다르게 말하면 안 된다).
 */
function plannerFor(
  runs: readonly RoutineRun[],
  routines: readonly Routine[],
  now: Date,
): (from: number, to: number) => number {
  const startOfToday = localDay(now.getTime());
  // 예정 루틴: 매일 하는 세트(기본 루틴, 없으면 가장 최근 세트 하나)를 매일 1회씩 한다고 본다(Q1).
  const scheduled = dailySet(routines);

  /*
   * 예정은 루틴이 **생긴 날(그날 포함)부터** 센다(4라운드 Q3). 주중에 만든 루틴의
   * 생성 전 요일까지 예정으로 치면 첫날 전부 해도 25–50%, 다음 주엔 "지난주보다
   * 86%p 올랐어요"가 나왔다(리뷰 r4 m1).
   *  - 생성일은 첫 수행일보다 늦을 수 없다 — 편집(PUT)이 created_at 을 리셋하던
   *    시절에 저장된 루틴은 생성일이 실제보다 늦다.
   *  - 생성 시각이 없으면(시드) 처음부터 있던 것으로 본다.
   *  - 기기 시계가 늦어 생성일이 내일로 보여도 오늘은 센다 — 분모 0 이면 "루틴 없음"이 된다.
   */
  const firstRun = new Map<string, number>();
  for (const run of runs) {
    const at = new Date(run.finishedAt).getTime();
    if (Number.isNaN(at)) continue;
    firstRun.set(
      run.routineId,
      Math.min(firstRun.get(run.routineId) ?? at, at),
    );
  }
  const since = (routine: Routine): number => {
    const created = Date.parse(routine.createdAt ?? "");
    if (Number.isNaN(created)) return -Infinity;
    const first = firstRun.get(routine.id) ?? created;
    return Math.min(localDay(Math.min(created, first)), startOfToday);
  };
  /*
   * 기본 루틴이 없어 다른 세트가 기준일 때는 **루틴을 처음 쓰기 시작한 날부터** 그 세트가 기준이었다고 본다.
   * 기준 세트의 생성일부터 세면 새 세트를 만들거나 담는 순간 지난 날의 분모가 0 이 되는데, 분자엔 다른 세트의
   * 지난 수행이 남아 달성률이 100%로 뛰고 지난 잔디가 전부 진해졌다(2026-12-04 리뷰).
   * 기본 루틴은 그대로 둔다. 다시 만들면 id 가 바뀌어 그 주가 새로 시작한다(weeklyAchievement 주석).
   */
  const fallbackStart = scheduled.some((routine) =>
    isBasicRoutine(routine.condition),
  )
    ? null
    : Math.min(...routines.map(since));
  const start = (routine: Routine) => fallbackStart ?? since(routine);
  /*
   * [from, to) 동안의 예정 단계 수. 이번 주는 **경과 일수**(월요일~오늘 포함)만 센다 —
   * 아직 오지 않은 요일을 미완료로 치면 주 초마다 달성률이 거짓으로 낮아진다(리뷰 m7).
   * DST 가 있는 시간대에서 하루가 23/25시간일 수 있어 round 로 나눈다.
   */
  return (from, to) =>
    scheduled.reduce((sum, routine) => {
      const days = Math.round((to - Math.max(from, start(routine))) / DAY_MS);
      return sum + routine.steps.length * Math.max(0, days);
    }, 0);
}

export function weeklyAchievement(
  runs: readonly RoutineRun[],
  routines: readonly Routine[],
  now: Date = new Date(),
): Achievement {
  const thisWeek = startOfWeek(now);
  const lastWeek = thisWeek - WEEK_MS;
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  ).getTime();
  const plannedIn = plannerFor(runs, routines, now);
  const planned = plannedIn(thisWeek, tomorrow);
  // 지난주는 완결된 주 — 생성 이후 7일 전체가 분모다. 지난주에 루틴이 없었으면 0 → 델타 null.
  const lastPlanned = plannedIn(lastWeek, thisWeek);

  /*
   * 분모(예정)가 현재 루틴 기준이므로 분자(완료)도 현재 루틴의 수행만 센다 —
   * 세트 삭제로 고아가 된 기록이 달성률을 부풀리지 않게 한다(재검토 N3:
   * 내 루틴만 수행 후 내 루틴 삭제 → 안 한 기본 루틴 기준 100%가 되던 문제).
   * 내 루틴 세트 수행도 분자에 들어간다(Q1): 상한은 아래 100% 자르기가 맡는다.
   * 부작용: 루틴을 다시 만들면 id 가 바뀌어 그 주 달성률이 리셋된다 —
   * 바뀐 예정표에 옛 수행을 섞어 세는 것보다 정직하다. (단계 편집은 id 를 유지한다.)
   */
  const stepsById = new Map(
    routines.map((routine) => [routine.id, routine.steps.length]),
  );

  const done = countSteps(runs, stepsById, thisWeek, thisWeek + WEEK_MS);
  const lastDone = countSteps(runs, stepsById, lastWeek, thisWeek);

  // 내 루틴 세트 수행이 분모 밖에서 더해지므로 100%에서 자른다. 101% 는 지표로 의미가 없다.
  const percent =
    planned === 0 ? null : Math.min(100, Math.round((done / planned) * 100));

  // 델타도 같은 분자 기준(현재 루틴의 수행)으로 판단해야 주간 비교가 성립한다.
  const hadLastWeek = runs.some((run) => {
    const at = new Date(run.finishedAt).getTime();
    return (
      stepsById.has(run.routineId) &&
      !Number.isNaN(at) &&
      at >= lastWeek &&
      at < thisWeek
    );
  });
  const lastPercent =
    lastPlanned === 0
      ? null
      : Math.min(100, Math.round((lastDone / lastPlanned) * 100));

  return {
    done,
    planned,
    percent,
    delta:
      percent === null || lastPercent === null || !hadLastWeek
        ? null
        : percent - lastPercent,
    hasRuns: done > 0,
  };
}

/** 잔디 한 칸 — 하루. */
export type GrassDay = {
  /** 그날 로컬 00:00 (epoch ms) */
  day: number;
  /** 0 = 안 함 · 1–4 = 진하기(완료 ÷ 예정). `null` = 아직 오지 않은 날(그리지 않는다) */
  level: 0 | 1 | 2 | 3 | 4 | null;
  /** 0~100. 그날 예정이 없었는데 했으면(루틴 생성 전·내 루틴 세트만) 한 일이 있는 만큼 100 */
  percent: number;
  isToday: boolean;
};

/** 진하기 경계 — 깃허브 잔디처럼 4단계. 조금이라도 했으면 1단계(0 과 구분된다). */
function grassLevel(ratio: number): 0 | 1 | 2 | 3 | 4 {
  if (ratio <= 0) return 0;
  if (ratio < 0.34) return 1;
  if (ratio < 0.67) return 2;
  if (ratio < 1) return 3;
  return 4;
}

/**
 * 루틴 잔디(요청 16, 2026-11-18) — 최근 `weeks` 주를 월요일 시작 열로 돌려준다(가장 오래된 주가 앞).
 * 칸 진하기는 **그날 완료 단계 ÷ 그날 예정 단계** — 주간 달성률과 같은 분자(현재 루틴, 루틴·하루당 1회분)와
 * 같은 분모(기본 세트, 생성일부터)다. 그래서 '이번 주 80%'인데 이번 주 칸이 비어 보이는 모순이 없다.
 */
export function routineGrass(
  runs: readonly RoutineRun[],
  routines: readonly Routine[],
  now: Date = new Date(),
  weeks = 26,
): GrassDay[][] {
  const plannedIn = plannerFor(runs, routines, now);
  const stepsById = new Map(
    routines.map((routine) => [routine.id, routine.steps.length]),
  );
  const today = localDay(now.getTime());
  const firstMonday = startOfWeek(now) - (weeks - 1) * WEEK_MS;

  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      // 날짜는 달력으로 더한다 — DST 가 있는 시간대에서 ms 를 더하면 자정이 어긋난다.
      const base = new Date(firstMonday);
      const day = new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate() + week * 7 + weekday,
      ).getTime();
      if (day > today) {
        return { day, level: null, percent: 0, isToday: false };
      }
      const next = new Date(day);
      const tomorrow = new Date(
        next.getFullYear(),
        next.getMonth(),
        next.getDate() + 1,
      ).getTime();
      const done = countSteps(runs, stepsById, day, tomorrow);
      const planned = plannedIn(day, tomorrow);
      const ratio =
        planned > 0 ? Math.min(1, done / planned) : done > 0 ? 1 : 0;
      return {
        day,
        level: grassLevel(ratio),
        percent: Math.round(ratio * 100),
        isToday: day === today,
      };
    }),
  );
}
