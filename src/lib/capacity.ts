/**
 * 선반 제품의 남은 양 추정 — 순수 함수(서버·클라이언트 어디서나 import 가능).
 *
 * 남은 양 = 용량 − (개봉 뒤 그 제품을 쓴 루틴 단계 수행 횟수 × 카테고리별 1회 사용량).
 * 결정 Q3(docs/plans/2026-11-18-store-meds-notify/). **추정치다** — 화면은 "약"을 붙이고
 * 기록 기반 추정이라는 걸 밝힌다. DB 읽기는 `src/lib/refill.ts` 가 한다.
 *
 * 단위는 ml·g 를 구분하지 않는다(크림 50g 과 토너 200ml 를 같은 숫자 축으로 본다).
 * 비율(ratio)만 맞으면 소진 판단에는 충분하다.
 */

/**
 * 카테고리 → [기본 용량, 1회 사용량]. **위에서부터 먼저 맞는 것을 쓴다.**
 *
 * 카테고리는 자유 문자열이다("선케어(자외선차단제)"·"스킨케어 - 토너"·"toner" 가 실제로 섞여 있다)
 * → stepIcon 과 같이 부분 일치로 본다. 순서가 곧 우선순위다:
 *  - 선케어를 크림보다 먼저 — "선크림"에 '크림'이 들어 있다.
 *  - 아이·립을 크림보다 먼저 — "아이크림"·"립밤".
 *  - 클렌징을 젤·오일보다 먼저 — "클렌징젤"은 세안제다.
 *
 * ponytail: 숫자는 시중 용기 크기·한 번 바르는 양의 감각치다(실측 아님). 사용자가 용량을 고칠 수
 * 있고, 1회 사용량이 틀리면 표 한 줄만 고치면 전 사용자에게 바로 반영된다(DB 에 저장하지 않는다).
 */
const RULES: ReadonlyArray<readonly [RegExp, number, number]> = [
  [/^선|자외선|썬|sun|spf/i, 50, 1],
  [/아이|눈가|eye/i, 20, 0.2],
  [/립|입술|lip/i, 10, 0.1],
  [/클렌|세안|cleans/i, 150, 1.5],
  [/마스크|팩|mask/i, 100, 5],
  [/토너|미스트|toner/i, 200, 2],
  [/에센스|essence/i, 150, 1],
  [/세럼|앰플|부스터|serum|ampoule/i, 30, 0.4],
  [/로션|에멀|lotion|emulsion/i, 150, 1],
  [/젤|gel/i, 300, 2],
  [/크림|밤|cream|balm/i, 50, 0.5],
];

/** 사용자가 적는 용량 상한(ml·g). 서버 검증과 입력창 max 가 같이 쓴다 — 대용량 바디워시도 이 안이다. */
export const CAPACITY_LIMIT_ML = 5000;

/** 어떤 카테고리도 못 맞추면 — "기타"·"미분류" 가 실제로 있다. */
const FALLBACK: readonly [number, number] = [100, 1];

function rule(category: string): readonly [number, number] {
  const found = RULES.find(([pattern]) => pattern.test(category.trim()));
  return found ? [found[1], found[2]] : FALLBACK;
}

/** 사용자가 용량을 모를 때 쓰는 카테고리 기본 용량(ml·g). */
export function defaultCapacityMl(category: string): number {
  return rule(category)[0];
}

/** 루틴 단계 한 번에 쓰는 양(ml·g). */
export function perUseMl(category: string): number {
  return rule(category)[1];
}

/**
 * 남은 양과 비율. 과사용(기록상 용량보다 많이 씀)이어도 음수가 되지 않는다 — 0 이 "다 씀"이다.
 * 소수 첫째 자리로 반올림한다(0.4 × 3 = 1.2000000000000002 같은 부동소수 꼬리 제거).
 */
export function estimateRemaining(input: {
  capacityMl: number;
  uses: number;
  category: string;
}): { remainingMl: number; ratio: number } {
  const { capacityMl, uses, category } = input;
  if (!(capacityMl > 0)) return { remainingMl: 0, ratio: 0 };

  const used = Math.max(0, uses) * perUseMl(category);
  const remainingMl = Math.round(Math.max(0, capacityMl - used) * 10) / 10;
  return { remainingMl, ratio: remainingMl / capacityMl };
}

/**
 * 며칠 남았나 = 남은 양 ÷ 최근 하루 평균 사용량.
 *
 * 평균 창은 최근 14일이되, 개봉한 지 14일이 안 됐으면 **개봉 뒤 일수**로 나눈다 — 사흘 전에 연
 * 병을 14로 나누면 쓰는 속도가 1/4 로 보여 알림이 늦어진다. 하루 미만은 하루로 본다.
 * 최근 사용 기록이 없으면 `null`(속도를 모른다 — 지어내지 않는다).
 */
export function estimateDaysLeft(input: {
  remainingMl: number;
  recentUses: number;
  perUseMl: number;
  openedDaysAgo: number;
}): number | null {
  const { remainingMl, recentUses, perUseMl: perUse, openedDaysAgo } = input;
  if (recentUses <= 0 || perUse <= 0) return null;

  const windowDays = Math.min(14, Math.max(1, openedDaysAgo));
  const perDay = (recentUses * perUse) / windowDays;
  return Math.floor(Math.max(0, remainingMl) / perDay);
}

/** "거의 다 썼어요" 경계 — 화면 문구도 이 값으로 가른다. */
export const LOW_RATIO = 0.15;

/** 재구매를 권할 때 — 남은 양 15% 이하 또는 7일 안에 다 쓸 것 같을 때(결정 Q3). */
export function needsRefill(input: {
  ratio: number;
  daysLeft: number | null;
}): boolean {
  return (
    input.ratio <= LOW_RATIO || (input.daysLeft !== null && input.daysLeft <= 7)
  );
}

/** LLM 이 공백·대소문자를 바꿔 쓴다(계약 함정) — RoutineRunner 의 사진 매칭과 같은 정규화. */
const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, "");

/**
 * 루틴 단계의 제품 이름(`using_product` — **id 가 아니라 이름**) → 선반 제품 id.
 * RoutineRunner `findStepPhoto` 와 같은 규칙: 정규화 후 정확 일치 → 서로 포함 순. 못 찾으면 null.
 */
export function matchShelfProduct(
  name: string,
  items: readonly { id: string; name: string }[],
): string | null {
  const target = normalize(name);
  if (!target) return null;
  const exact = items.find((item) => normalize(item.name) === target);
  if (exact) return exact.id;
  const partial = items.find((item) => {
    const own = normalize(item.name);
    return own !== "" && (own.includes(target) || target.includes(own));
  });
  return partial?.id ?? null;
}

/**
 * 수행된 단계들 → 제품별 사용 횟수.
 *
 * - 개봉(`openedAt`) **이전** 수행은 세지 않는다 — 재구매로 새 병을 열면 자연히 0부터 다시 센다.
 * - `recentUses` 는 그중 `recentSince` 이후 것(하루 평균 속도용).
 * - 한 단계에 같은 제품 이름이 두 번 적혀도 한 번 쓴 것으로 센다.
 */
export function tallyUses(input: {
  items: readonly { id: string; name: string; openedAt: Date }[];
  steps: readonly { startedAt: Date; usingProduct: readonly string[] }[];
  recentSince: Date;
}): Map<string, { uses: number; recentUses: number }> {
  const tally = new Map<string, { uses: number; recentUses: number }>();
  for (const item of input.items)
    tally.set(item.id, { uses: 0, recentUses: 0 });

  for (const step of input.steps) {
    const ids = new Set(
      step.usingProduct
        .map((name) => matchShelfProduct(name, input.items))
        .filter((id) => id !== null),
    );
    for (const id of ids) {
      const item = input.items.find((candidate) => candidate.id === id);
      const count = tally.get(id);
      if (!item || !count || step.startedAt < item.openedAt) continue;
      count.uses += 1;
      if (step.startedAt >= input.recentSince) count.recentUses += 1;
    }
  }
  return tally;
}
