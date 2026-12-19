/**
 * 루틴 포인트 규칙(순수 함수). 서버(적립·결제)와 화면(안내 문구)이 같은 숫자를 쓰게 한 곳에 둔다.
 * 계획서: docs/plans/2026-12-19-apple-ui-ir D3.
 *
 * 1P = 1원. 적게, 꾸준히 쌓이게 정했다(루틴 한 번 20P, 하루 3번까지, 7일 연속마다 200P, 처음 1,000P).
 * **쓰는 곳은 브랜드 이벤트 제품뿐이다**(2026-12-19 결정). 포인트로 깎아 주는 돈을 그 제품 브랜드의
 * 이벤트 예산이 지게 해서, 유틴이 현금성 포인트 원가를 떠안지 않는다(아니면 매일 하는 사용자 한 명의 월 적립이
 * 수수료보다 커진다. IR 심사 지적).
 */

export const WELCOME_POINTS = 1000;
export const ROUTINE_POINTS = 20;
/** 내 루틴 세트는 개수 제한이 없다. 하루 적립 횟수를 묶지 않으면 루틴을 여러 개 돌려 쌓을 수 있다. */
export const DAILY_ROUTINE_AWARD_CAP = 3;
export const STREAK_EVERY = 7;
export const STREAK_BONUS = 200;
/** 포인트 사용 단위는 1P. 이벤트 제품 금액을 넘을 수 없다. */
export const MAX_SPEND = 1_000_000;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 한국 시각 기준 날짜 키(YYYY-MM-DD). 하루 한 번 규칙과 연속 일수의 기준이다. */
export function kstDay(at: Date): string {
  return new Date(at.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 방금 끝난 수행으로 보는 폭(앞뒤). 기기 시계 오차와 실패 뒤 재시도(처음 시각을 다시 보낸다)를 받아 준다. */
export const FRESH_RUN_MS = 3 * 60 * 60 * 1000;

/**
 * 이 수행을 적립할 날(KST). 날짜는 **서버 시각**으로 정한다. finishedAt 은 클라이언트가 보내는 값이라
 * 지난 날짜를 보내면 날마다 새 적립 키와 연속 보너스 키가 생겼다(2026-12-19 리뷰).
 * 방금 끝난 수행이 아니면 null: 늦게 올라온 기록은 남지만 포인트는 없다.
 */
export function awardDay(finishedAt: Date, now: Date): string | null {
  return Math.abs(now.getTime() - finishedAt.getTime()) <= FRESH_RUN_MS
    ? kstDay(now)
    : null;
}

function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/**
 * 연속 일수: `today` 부터 거꾸로, 루틴을 한 날이 끊기지 않고 이어진 날 수.
 * 오늘 아직 안 했으면 어제부터 센다(아침에 앱을 열었다고 연속이 0 으로 보이면 억울하다).
 */
export function streakDays(days: Iterable<string>, today: string): number {
  const done = new Set(days);
  let cursor = done.has(today) ? today : shiftDay(today, -1);
  let count = 0;
  while (done.has(cursor)) {
    count += 1;
    cursor = shiftDay(cursor, -1);
  }
  return count;
}

/** 이번 루틴 적립액. 오늘 이미 받은 횟수가 상한이면 0. 이벤트 플레이리스트면 배수. */
export function routineAward(awardedToday: number, multiplier = 1): number {
  if (awardedToday >= DAILY_ROUTINE_AWARD_CAP) return 0;
  const safe = Number.isInteger(multiplier)
    ? Math.min(Math.max(multiplier, 1), 5)
    : 1;
  return ROUTINE_POINTS * safe;
}

/** 연속 보너스: 7일, 14일, 21일 … 째 되는 날 한 번. */
export function streakBonus(streak: number): number {
  return streak > 0 && streak % STREAK_EVERY === 0 ? STREAK_BONUS : 0;
}

/** 다음 연속 보너스까지 남은 날(오늘 포함 계산). 홈의 고양이·칩 문구용. */
export function daysToNextBonus(streak: number): number {
  return STREAK_EVERY - (streak % STREAK_EVERY);
}

/** 주문 중 포인트를 쓸 수 있는 금액: 이벤트가로 담은 줄의 합. 서버(결제)와 결제 화면이 같은 식을 쓴다. */
export function eventSpendable(
  items: readonly { price: number; qty: number; event?: string | null }[],
): number {
  return items.reduce(
    (sum, item) => (item.event ? sum + item.price * item.qty : sum),
    0,
  );
}

/**
 * 결제에 쓸 포인트 검증. 정수, 0 이상, 잔액 이하, 쓸 수 있는 금액(`eventSpendable`) 이하.
 * 조용히 줄이지 않는다(사용자가 고른 값과 다른 결제가 된다). 맞지 않으면 사유 문자열.
 */
export function checkSpend(
  requested: unknown,
  balance: number,
  spendable: number,
): number | string {
  if (requested === undefined || requested === null) return 0;
  if (
    typeof requested !== "number" ||
    !Number.isInteger(requested) ||
    requested < 0 ||
    requested > MAX_SPEND
  )
    return "사용할 포인트가 올바르지 않습니다.";
  if (requested > balance) return "가진 포인트보다 많이 쓸 수 없어요.";
  if (requested > spendable)
    return "포인트는 이벤트 제품 금액까지만 쓸 수 있어요.";
  return requested;
}

/** 이벤트 할인가. 원 단위 내림 후 10원 단위로 내린다(가격 표시가 지저분해지지 않게). */
export function eventPrice(price: number, discountPct: number): number {
  if (!Number.isInteger(discountPct) || discountPct <= 0 || discountPct >= 100)
    return price;
  return Math.floor((price * (100 - discountPct)) / 100 / 10) * 10;
}

/** 이벤트가 지금 열려 있나. 시작·끝이 비어 있으면 그쪽은 열린 것으로 본다. */
export function isEventOpen(
  startsAt: Date | null,
  endsAt: Date | null,
  now: Date,
): boolean {
  if (startsAt && now < startsAt) return false;
  if (endsAt && now > endsAt) return false;
  return true;
}
