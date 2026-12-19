/**
 * 알림 스케줄러 — 서버 프로세스 안 1분 주기 `setInterval`. **서버 전용**.
 *
 * 배포가 단일 컨테이너(docker-compose `app` 1개)라 프로세스 안 타이머로 충분하다. 큐·cron 을 더하지 않는다.
 * ponytail: 매 주기 켠 사용자 전원의 30일 기록을 다시 읽는다 — 사용자가 수천 명이 되면
 *           하루 1번 사용자별 예정 시각을 계산해 두고 그 시각에만 깨운다.
 */

import { findRefillCandidates } from "@/lib/refill";
import { selectRows } from "@/lib/db/pool";
import { serverEnv } from "@/lib/env";

import { deliver } from "./deliver";
import {
  dueRoutineSlots,
  isRefillHour,
  localClock,
  LOOKBACK_DAYS,
  refillNotice,
  routineNotice,
  type RunLike,
} from "./routine";

const TICK_MS = 60_000;

/** dev HMR·register 재호출에도 타이머는 하나 — 풀(`pool.ts`)과 같은 전역 고정 기법. */
const globalForNotify = globalThis as typeof globalThis & {
  __alNotifyTimer?: ReturnType<typeof setInterval>;
};

/**
 * 사용자별 "오늘 재구매 확인함" — 1분마다 `findRefillCandidates` 를 다시 돌리지 않게.
 * 재기동하면 비지만 dedupe 키가 하루 1번을 지킨다(다시 확인할 뿐 다시 보내지 않는다).
 */
const refillCheckedDay = new Map<string, string>();

/** 같은 오류를 1분마다 찍지 않는다 — 운영 DB 에 012 가 아직 없을 때 로그가 도배된다. */
let lastError = "";
function warnOnce(scope: string, error: unknown): void {
  const message = `${scope}: ${error instanceof Error ? error.message : String(error)}`;
  if (message === lastError) return;
  lastError = message;
  console.warn("[notify]", message);
}

/** 프로덕션(또는 NOTIFY_SCHEDULER=on)에서만 시작 — `serverEnv.notifyScheduler` 주석 참고. */
export function startNotifyScheduler(): void {
  if (!serverEnv.notifyScheduler || globalForNotify.__alNotifyTimer) return;

  let running = false;
  globalForNotify.__alNotifyTimer = setInterval(() => {
    // 한 주기가 1분을 넘기면(DB 지연) 겹쳐 돌지 않고 다음 주기로 넘긴다.
    if (running) return;
    running = true;
    tick(new Date())
      .catch((error: unknown) => warnOnce("tick", error))
      .finally(() => {
        running = false;
      });
  }, TICK_MS);
  // 타이머 때문에 프로세스 종료가 막히지 않게.
  globalForNotify.__alNotifyTimer.unref();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function tick(now: Date): Promise<void> {
  const prefs = await selectRows(
    "SELECT user_id, tz FROM notification_prefs WHERE enabled = 1",
  );
  if (prefs.length === 0) return;

  const since = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000);
  // 루틴을 다시 만들면 옛 기록의 routine_id 가 고아가 된다(FK 없음, 의도) — LEFT JOIN 으로 남기고 시간대는 시각으로 추정.
  const runRows = await selectRows(
    `SELECT r.user_id, r.started_at, rt.time_slot
       FROM routine_runs r
       JOIN notification_prefs p ON p.user_id = r.user_id AND p.enabled = 1
       LEFT JOIN routines rt ON rt.id = r.routine_id
      WHERE r.started_at >= ?`,
    [since],
  );

  const runsByUser = new Map<string, RunLike[]>();
  for (const row of runRows) {
    if (!isRecord(row)) continue;
    const { user_id: userId, started_at: startedAt, time_slot: slot } = row;
    if (typeof userId !== "string" || !(startedAt instanceof Date)) continue;
    const runs = runsByUser.get(userId) ?? [];
    runs.push({
      startedAt,
      slot: slot === "am" || slot === "pm" ? slot : null,
    });
    runsByUser.set(userId, runs);
  }

  for (const pref of prefs) {
    if (!isRecord(pref)) continue;
    const { user_id: userId, tz } = pref;
    if (typeof userId !== "string" || typeof tz !== "string") continue;

    // 한 사용자의 실패(깨진 tz 등)가 나머지 사용자를 막지 않게 사용자 단위로 감싼다.
    try {
      const clock = localClock(now, tz);
      const runs = runsByUser.get(userId) ?? [];
      for (const slot of dueRoutineSlots({ runs, now, tz })) {
        await deliver(userId, routineNotice(slot, clock));
      }

      if (
        isRefillHour(clock.hour) &&
        refillCheckedDay.get(userId) !== clock.day
      ) {
        for (const candidate of await findRefillCandidates(userId)) {
          await deliver(userId, refillNotice(candidate, clock.day));
        }
        // 성공한 뒤에 표시 — 실패(011 미적용 등)면 다음 주기에 다시 시도한다(로그는 warnOnce 가 1번만).
        refillCheckedDay.set(userId, clock.day);
      }
    } catch (error) {
      warnOnce("user", error);
    }
  }
}
