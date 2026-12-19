/**
 * 알림 판정 — 순수 함수(DB·시계 없음). 스케줄러(`scheduler.ts`)가 1분마다 부른다.
 *
 * 루틴 알림 시각(결정 Q5): 시간대(아침·저녁)별 **최근 수행 시작 시각의 중앙값 10분 전**.
 * 기록이 3번 미만이면 알림 없음(추측으로 깨우지 않는다), 그날 그 시간대를 이미 했으면 생략.
 */

import { isNight } from "@/app/(home)/hooks/catMood";
import { LOW_RATIO } from "@/lib/capacity";

export type Slot = "am" | "pm";

export type Notice = {
  kind: "routine" | "refill" | "info";
  title: string;
  body: string;
  /** 앱 안 경로. 서비스워커·알림함이 이리로 연다. */
  link: string | null;
  /** UNIQUE(user_id, dedupe_key) — 같은 키는 한 번만 들어간다(= 한 번만 푸시). */
  dedupeKey: string;
};

/**
 * 하루 경계 = 로컬 04:00. 자정을 넘겨 하는 저녁 루틴(23:50·00:10)을 **같은 날 저녁**으로 묶는다.
 * 경계를 자정으로 두면 23:50 과 00:10 의 중앙값이 정오 근처로 튀고, 00:10 에 한 루틴이
 * "다음 날 이미 함"으로 잡혀 그날 저녁 알림이 빠진다.
 * ponytail: 04시에 루틴을 하는 사람은 하루가 갈린다 — 그런 사용자가 보이면 사용자별 경계로.
 */
export const DAY_START_MIN = 4 * 60;
export const LEAD_MIN = 10;
export const MIN_RUNS = 3;
/** 이 기간의 기록만 본다 — 습관이 바뀌면 한 달 안에 따라간다. */
export const LOOKBACK_DAYS = 30;
/**
 * 예정 시각부터 이 시간 안이면 보낸다(= 평소 시작 시각까지). 스케줄러가 재기동으로 한두 주기
 * 놓쳐도 그날 알림을 잃지 않고, 평소 시각을 넘기면 "늦은 알림"을 보내지 않는다.
 */
export const SEND_WINDOW_MIN = LEAD_MIN;
/** 시간대를 모르는 기록(루틴을 다시 만들어 원래 루틴이 지워짐)은 로컬 15시 전이면 아침으로 본다. */
const AM_BEFORE_HOUR = 15;

const DAY_MS = 86_400_000;

/** 로컬 시계 — `day`·`minute` 는 04시 경계 기준, `hour` 는 실제 로컬 시(0–23). */
export type LocalClock = { day: string; minute: number; hour: number };

/** 브라우저가 보낸 tz 가 진짜 IANA 이름인지. 틀리면 Intl 이 RangeError 를 던진다. */
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * `at` 의 `tz` 로컬 시계. 4시간을 빼고 로컬 날짜·시각을 읽어 하루 경계를 04시로 옮긴다.
 * ponytail: 서머타임 전환일엔 경계가 1시간 어긋난다(한국은 서머타임 없음).
 */
export function localClock(at: Date, tz: string): LocalClock {
  const shifted = new Date(at.getTime() - DAY_START_MIN * 60_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    // h23 — 일부 런타임이 자정을 "24"로 내는 것을 막는다.
    hourCycle: "h23",
  }).formatToParts(shifted);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";

  const minute = Number(get("hour")) * 60 + Number(get("minute"));
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    minute,
    hour: Math.floor((minute + DAY_START_MIN) / 60) % 24,
  };
}

/** 시작 시각(04시 경계 분)들의 중앙값 10분 전. 3번 미만이면 null. */
export function predictNotifyMinute(starts: readonly number[]): number | null {
  if (starts.length < MIN_RUNS) return null;
  const sorted = [...starts].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid]
      : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  // 04:05 처럼 경계 바로 뒤면 10분 전이 전날로 넘어간다 — 경계에 붙여 그날 첫 주기에 보낸다.
  return Math.max(0, median - LEAD_MIN);
}

export type RunLike = { startedAt: Date; slot: Slot | null };

/** 지금 루틴 알림을 보낼 시간대들. */
export function dueRoutineSlots(input: {
  runs: readonly RunLike[];
  now: Date;
  tz: string;
}): Slot[] {
  const today = localClock(input.now, input.tz);
  const recent = input.runs.filter(
    (run) =>
      input.now.getTime() - run.startedAt.getTime() <= LOOKBACK_DAYS * DAY_MS,
  );

  const due: Slot[] = [];
  for (const slot of ["am", "pm"] as const) {
    const clocks = recent
      .map((run) => ({ run, clock: localClock(run.startedAt, input.tz) }))
      .filter(
        ({ run, clock }) =>
          (run.slot ??
            (clock.hour >= DAY_START_MIN / 60 && clock.hour < AM_BEFORE_HOUR
              ? "am"
              : "pm")) === slot,
      )
      .map(({ clock }) => clock);

    if (clocks.some((clock) => clock.day === today.day)) continue;

    const target = predictNotifyMinute(clocks.map((clock) => clock.minute));
    if (target === null) continue;
    const late = today.minute - target;
    if (late >= 0 && late < SEND_WINDOW_MIN) due.push(slot);
  }
  return due;
}

/**
 * 밤(catMood 의 `isNight` — 고양이와 같은 기준) 저녁 알림 멘트(요청 14).
 * 아침 알림은 05시대여도 밤 멘트를 쓰지 않는다 — 일어날 시간에 "푹 자요"는 반대말이다.
 */
export const NIGHT_ROUTINE_LINES = [
  "저녁 루틴하고 푹 자요! 자는 동안 피부가 회복해요",
  "꿀잠 전에 세수 한 번! 내일 아침 피부가 반짝여요",
  "하암… 루틴 끝내고 같이 자요. 꿀잠이 최고의 보습이에요",
];

/** 같은 날엔 같은 멘트(재전송·여러 기기에서 말이 바뀌지 않게), 날마다 돌려 쓴다. */
export function nightLine(day: string): string {
  const dayOfMonth = Number(day.slice(8, 10)) || 0;
  return NIGHT_ROUTINE_LINES[dayOfMonth % NIGHT_ROUTINE_LINES.length];
}

export function routineNotice(slot: Slot, clock: LocalClock): Notice {
  const morning = slot === "am";
  return {
    kind: "routine",
    // 고양이 유틴의 목소리(2026-12-19, 계획서 D5): 제목은 유틴이 부르는 말, 본문은 할 일 하나.
    title: morning ? "유틴: 아침 루틴 할 시간!" : "유틴: 나 꼬질해지는 중…",
    body: morning
      ? "3분이면 돼. 나도 같이 씻을래"
      : isNight(clock.hour)
        ? nightLine(clock.day)
        : "저녁 루틴 하고 같이 뽀송해지자",
    link: "/routine",
    dedupeKey: `routine:${slot}:${clock.day}`,
  };
}

/** 재구매 알림은 낮에만 — 새벽에 "다 썼어요"로 깨우지 않는다. */
export const REFILL_HOURS = { from: 10, until: 21 } as const;

export function isRefillHour(hour: number): boolean {
  return hour >= REFILL_HOURS.from && hour < REFILL_HOURS.until;
}

/** title 컬럼이 VARCHAR(120) 이라 긴 제품명은 줄인다(products.name 은 255 까지). */
const NAME_MAX = 40;

export function refillNotice(
  candidate: {
    productId: string;
    productName: string;
    ratio: number;
    daysLeft: number | null;
    /** 상점에서 파는가 — 아니면 상점으로 보내지 않는다(없는 상품 상세는 막다른 길). */
    inStore: boolean;
  },
  day: string,
): Notice {
  const name =
    candidate.productName.length > NAME_MAX
      ? `${candidate.productName.slice(0, NAME_MAX - 1)}…`
      : candidate.productName;
  const days =
    candidate.daysLeft === null ? null : Math.round(candidate.daysLeft);
  const percent = Math.round(candidate.ratio * 100);
  const next = candidate.inStore
    ? "상점에서 바로 다시 살 수 있어요"
    : "다 쓰기 전에 챙겨 두세요";
  // 추정이 바닥(0)에 닿으면 "0일쯤 쓸 만큼"이 된다(실제 발송 문구에서 확인) — 숫자 없이 말한다.
  // 양이 적어 걸렸는데 쓰는 속도가 느리면 "154일쯤 남았어요"가 됐다(실제 발송 문구). 날짜는 7일 안일 때만 말한다.
  const body =
    days !== null && days >= 1 && days <= 7
      ? `${days}일쯤 쓸 만큼 남았어요. 떨어지기 전에 미리 채워 둘까요?`
      : percent >= 1
        ? `${percent}%쯤 남았어요. ${next}`
        : `거의 바닥이에요. ${next}`;
  return {
    kind: "refill",
    // 양은 남았는데 빨리 쓰는 중이면 "거의 다 썼어요"가 아니다. 선반 카드 문구와 같은 말로 맞춘다.
    title: `${name} ${candidate.ratio <= LOW_RATIO ? "거의 다 썼어요" : "곧 떨어져요"}`,
    body,
    link: candidate.inStore
      ? `/store/${candidate.productId}`
      : "/scan?tab=shelf",
    // 제품마다 하루 1번.
    dedupeKey: `refill:${candidate.productId}:${day}`,
  };
}
