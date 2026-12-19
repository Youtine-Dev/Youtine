/**
 * 바르는 약 단계를 루틴 단계 사이에 끼운다 — **수행 화면이 실행 시점에** 한다(결정 Q7).
 * 루틴(AI 생성) 자체는 건드리지 않으므로 루틴을 다시 만들어도 약 설정이 남는다.
 *
 * ⚠️ 약 단계는 **수행 기록에 섞지 않는다** — 기록(`completedStepIds`)은 주간 달성률(`achievement.ts`)과
 * 선반 남은 양(`refill.ts`)의 입력이라, 약 단계가 들어가면 둘 다 틀어진다. `completedStepIds` 를 쓸 것.
 */

import type { Medication, MedPosition } from "@/api/meds";
import type { RoutineStep, RoutineTime } from "@/types/skincare";

/** 약 단계 id 접두사 — 루틴 단계 id(UUID)와 겹치지 않는다. */
const MED_PREFIX = "med:";

/** 수행 화면이 그리는 단계. `med` 가 있으면 약 단계다. */
export type RunStep = RoutineStep & { med?: Medication };

/*
 * 단계 이름은 LLM 이 쓴 자유 문자열이라("이중 세안", "수분크림") 키워드로 본다.
 * ponytail: 키워드 매칭 — 못 맞히면 '마지막'으로 간다. 어긋나는 이름이 보이면 여기에 단어를 더한다.
 */
const CLEANSE = /클렌징|클렌저|세안|폼|워시/;
/** 선크림·클렌징크림의 '크림'을 보습으로 보지 않는다. */
const SUNSCREEN = /자외선|선크림|선케어|선스크린|썬|sun|spf/i;
const MOISTURIZE = /크림|로션|보습|모이스처|에멀전|에멀젼/;

const isMoisturize = (name: string) =>
  MOISTURIZE.test(name) && !SUNSCREEN.test(name) && !CLEANSE.test(name);

/** 기기 시간대의 오늘 — `YYYY-MM-DD`(DB DATE 와 같은 모양이라 문자열 비교가 된다). */
export const localToday = (now: Date = new Date()) =>
  now.toLocaleDateString("sv-SE");

/** 이 시간대(아침·저녁)에, 오늘 바를 약. 끈 약·기간 밖(시작·끝 포함)은 뺀다. */
export function medsFor(
  meds: readonly Medication[],
  time: RoutineTime,
  today: string,
): Medication[] {
  return meds.filter(
    (med) =>
      med.active &&
      (time === "am" ? med.useAm : med.usePm) &&
      (med.startDate === null || med.startDate <= today) &&
      (med.endDate === null || today <= med.endDate),
  );
}

/**
 * 약을 끼울 자리(원래 단계 기준 인덱스 — 그 단계 **앞**에 들어간다). 못 찾으면 '마지막'.
 * '마지막'은 선크림 **앞**이다 — 선크림은 맨 위 층이어야 해서, 그 위에 약을 바르면 둘 다 제대로 못 한다
 * (P4 검토: 아침 루틴에서 약이 선크림 뒤로 갔다).
 */
function insertAt(steps: readonly RoutineStep[], position: MedPosition) {
  const sun = steps.findIndex((step) => SUNSCREEN.test(step.routineName));
  const last = sun < 0 ? steps.length : sun;
  if (position === "after_cleanse") {
    const first = steps.findIndex((step) => CLEANSE.test(step.routineName));
    if (first < 0) return last;
    // 이중 세안(오일 → 폼)이면 세안이 다 끝난 뒤 — '세안 직후'다.
    let end = first + 1;
    while (end < steps.length && CLEANSE.test(steps[end].routineName)) end++;
    return end;
  }
  if (position === "before_moisturize") {
    const at = steps.findIndex((step) => isMoisturize(step.routineName));
    return at < 0 ? last : at;
  }
  return last;
}

/** 루틴 단계 + 약 단계. 같은 자리의 약은 받은 순서(등록순)대로. */
export function withMedSteps(
  steps: readonly RoutineStep[],
  meds: readonly Medication[],
): RunStep[] {
  const slots = meds.map((med) => insertAt(steps, med.position));
  const out: RunStep[] = [];
  for (let index = 0; index <= steps.length; index++) {
    meds.forEach((med, i) => {
      if (slots[i] === index) out.push(medStep(med));
    });
    if (index < steps.length) out.push(steps[index]);
  }
  return out;
}

function medStep(med: Medication): RunStep {
  return {
    id: `${MED_PREFIX}${med.id}`,
    routineName: "바르는 약",
    estimatedTime: 0,
    usingProduct: [med.drugName],
    howToUse: [],
    tips: [],
    warning: [],
    med,
  };
}

/**
 * 이 루틴을 수행할 때의 단계 목록(약 포함): 수행 화면 밖(홈 '이어서 하기'·루틴 탭·플레이리스트)이
 * 단계 번호를 읽을 때 쓴다. 진행 중이면 그 회차에 고정한 약(`frozenRunMeds`), 아니면 오늘 약.
 * 화면마다 따로 계산하면 번호가 어긋난다(P4 검토 확정: 약 단계에서 나오면 '이어서'가 1단계로 갔다).
 */
export function runSteps(
  routine: { steps: readonly RoutineStep[]; time: RoutineTime },
  meds: readonly Medication[],
  today: string,
  frozen?: readonly Medication[],
): RunStep[] {
  return withMedSteps(
    routine.steps,
    frozen ?? medsFor(meds, routine.time, today),
  );
}

/** 수행 기록에 남길 단계 id — 약 단계와 건너뛴 단계를 뺀다. */
export function completedStepIds(
  steps: readonly { id: string }[],
  skipped: ReadonlySet<string>,
): string[] {
  return steps
    .filter((step) => !step.id.startsWith(MED_PREFIX) && !skipped.has(step.id))
    .map((step) => step.id);
}
