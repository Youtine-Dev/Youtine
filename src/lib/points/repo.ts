/**
 * 포인트 장부 읽기·쓰기. **서버 전용**(DB 접속). 클라이언트에서 import 하지 말 것.
 * 규칙 숫자는 `rules.ts`(순수 함수)에 있다.
 */

import type { PoolConnection } from "mysql2/promise";

import { followCode } from "@/lib/share/code";
import {
  ensureUser,
  execute,
  selectRows,
  withTransaction,
  type SqlParam,
} from "@/lib/db/pool";

import {
  awardDay,
  isEventOpen,
  kstDay,
  routineAward,
  streakBonus,
  streakDays,
  WELCOME_POINTS,
} from "./rules";

export type PointEntry = {
  id: string;
  delta: number;
  reason: string;
  memo: string;
  createdAt: string;
};

export type PointSummary = {
  balance: number;
  /** 루틴 포인트를 받은 날로 센 연속 일수(오늘 아직 안 받았으면 어제까지) */
  streak: number;
  /** 오늘 루틴 적립 횟수 */
  awardedToday: number;
  history: PointEntry[];
};

export type RunReward = {
  earned: number;
  bonus: number;
  multiplier: number;
  streak: number;
  balance: number;
};

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? { ...value } : null;

const asDate = (value: unknown): Date | null => {
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
};

/** 트랜잭션 안이면 그 연결로, 아니면 풀로 읽는다. 행 좁히기는 부른 쪽이 한다. */
async function readRows(
  sql: string,
  params: SqlParam[],
  conn?: PoolConnection,
): Promise<unknown[]> {
  if (!conn) return selectRows(sql, params);
  const [rows] = await conn.execute(sql, params);
  return Array.isArray(rows) ? rows : [];
}

/** 처음 쓰는 사람에게 환영 포인트를 한 번 준다(멱등: ref 'welcome'). */
export async function ensureWelcome(userId: string): Promise<void> {
  await ensureUser(userId);
  await execute(
    `INSERT IGNORE INTO point_ledger (id, user_id, delta, reason, ref, memo)
     VALUES (?, ?, ?, 'welcome', 'welcome', '처음 오신 걸 환영해요')`,
    [crypto.randomUUID(), userId, WELCOME_POINTS],
  );
}

export async function balanceOf(
  userId: string,
  conn?: PoolConnection,
): Promise<number> {
  const [row] = await readRows(
    `SELECT COALESCE(SUM(delta), 0) AS balance FROM point_ledger WHERE user_id = ?`,
    [userId],
    conn,
  );
  return Number(record(row)?.balance) || 0;
}

/**
 * 루틴 포인트를 받은 날(KST) 목록. 연속 일수와 연속 보너스의 근거다.
 * 수행 기록(routine_runs.finished_at)은 클라이언트가 보낸 시각이라 지난 날짜를 채워 연속을 지어낼 수 있다.
 * 적립 행의 created_at 은 서버가 적립한 시각이다.
 * ponytail: 기간을 자르지 않고 다 읽는다(사용자당 하루 3행까지). 수년치가 쌓여 느려지면 끊긴 날까지만 읽는다.
 */
async function awardDays(
  userId: string,
  conn?: PoolConnection,
): Promise<string[]> {
  const rows = await readRows(
    `SELECT created_at FROM point_ledger WHERE user_id = ? AND reason = 'routine'`,
    [userId],
    conn,
  );
  return rows
    .map((row) => asDate(record(row)?.created_at))
    .filter((date): date is Date => date !== null)
    .map(kstDay);
}

async function awardedOn(
  userId: string,
  day: string,
  conn?: PoolConnection,
): Promise<number> {
  const [row] = await readRows(
    `SELECT COUNT(*) AS n FROM point_ledger
      WHERE user_id = ? AND reason = 'routine' AND ref LIKE ?`,
    [userId, `${day}:%`],
    conn,
  );
  return Number(record(row)?.n) || 0;
}

/** 장부에 한 줄 넣는다(트랜잭션 안). 같은 (사용자, 사유, ref) 가 이미 있으면 넣지 않고 false. */
async function addEntry(
  conn: PoolConnection,
  entry: {
    userId: string;
    delta: number;
    reason: "routine" | "streak";
    ref: string;
    memo: string;
    at: Date;
  },
): Promise<boolean> {
  const [result] = await conn.execute(
    `INSERT IGNORE INTO point_ledger (id, user_id, delta, reason, ref, memo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      entry.userId,
      entry.delta,
      entry.reason,
      entry.ref,
      entry.memo,
      entry.at,
    ],
  );
  return (
    !Array.isArray(result) &&
    "affectedRows" in result &&
    result.affectedRows > 0
  );
}

export async function pointSummary(userId: string): Promise<PointSummary> {
  const today = kstDay(new Date());
  const [balance, days, awardedToday, rows] = await Promise.all([
    balanceOf(userId),
    awardDays(userId),
    awardedOn(userId, today),
    selectRows(
      `SELECT id, delta, reason, memo, created_at FROM point_ledger
        WHERE user_id = ? ORDER BY created_at DESC, id LIMIT 60`,
      [userId],
    ),
  ]);
  const history = rows.flatMap((row) => {
    const r = record(row);
    const created = asDate(r?.created_at);
    if (!r || !created) return [];
    return [
      {
        id: String(r.id),
        delta: Number(r.delta) || 0,
        reason: String(r.reason),
        memo: typeof r.memo === "string" ? r.memo : "",
        createdAt: created.toISOString(),
      },
    ];
  });
  return { balance, streak: streakDays(days, today), awardedToday, history };
}

/**
 * 이벤트 플레이리스트에서 담은 루틴이면 그 이벤트의 포인트 배수(열려 있을 때만). 아니면 1.
 * 담은 루틴의 저장 단위가 `따라 하기:<공유 코드>` 라 코드로 이벤트를 찾는다.
 */
async function multiplierFor(condition: string, now: Date): Promise<number> {
  const code = followCode(condition);
  if (!code) return 1;
  const [row] = await selectRows(
    `SELECT point_multiplier, starts_at, ends_at FROM share_features
      WHERE code = ? AND section = 'event' AND active = 1`,
    [code],
  );
  const r = record(row);
  if (!r) return 1;
  if (!isEventOpen(asDate(r.starts_at), asDate(r.ends_at), now)) return 1;
  return Number(r.point_multiplier) || 1;
}

/**
 * 방금 저장된 수행에 포인트를 준다. 같은 루틴은 하루(KST) 한 번, 하루 3번까지, 7일 연속마다 보너스.
 * 날짜는 서버 시각으로 정하고, 방금 끝난 수행이 아니면 주지 않는다(`awardDay`).
 * 멱등하다(유니크 키 + INSERT IGNORE): 같은 수행을 다시 보내도 두 번 적립되지 않는다.
 * 완료한 단계가 없으면 주지 않는다.
 */
export async function awardForRun(input: {
  userId: string;
  routineId: string;
  finishedAt: Date;
  completedSteps: number;
}): Promise<RunReward | null> {
  if (input.completedSteps <= 0) return null;
  // ref 날짜와 created_at(DATETIME, 초 단위)을 같은 값에서 만든다. ms 를 먼저 버려야 DB 가 어떻게 다루든 같은 날이다.
  const now = new Date();
  now.setUTCMilliseconds(0);
  const today = awardDay(input.finishedAt, now);
  if (!today) return null;

  const { userId, routineId } = input;
  const [routine] = await selectRows(
    "SELECT name, `condition` FROM routines WHERE id = ? AND user_id = ?",
    [routineId, userId],
  );
  const r = record(routine);
  if (!r) return null;
  const multiplier = await multiplierFor(String(r.condition), now);
  const name = String(r.name).slice(0, 60);

  return withTransaction(async (conn) => {
    /*
     * 같은 사용자의 적립을 한 줄로 세운다(결제와 같은 잠금). 세기와 넣기 사이에 다른 요청이 끼면
     * 하루 3번 상한을 넘는다. 잠금을 첫 읽기보다 먼저 걸어야 아래 COUNT 가 앞 요청의 커밋을 본다.
     */
    await conn.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
      userId,
    ]);
    const amount = routineAward(
      await awardedOn(userId, today, conn),
      multiplier,
    );
    let earned = 0;
    if (
      amount > 0 &&
      (await addEntry(conn, {
        userId,
        delta: amount,
        reason: "routine",
        ref: `${today}:${routineId}`,
        memo: multiplier > 1 ? `${name} (이벤트 ${multiplier}배)` : name,
        at: now,
      }))
    )
      earned = amount;

    const streak = streakDays(await awardDays(userId, conn), today);
    const bonusAmount = streakBonus(streak);
    let bonus = 0;
    if (
      bonusAmount > 0 &&
      (await addEntry(conn, {
        userId,
        delta: bonusAmount,
        reason: "streak",
        ref: `streak:${today}`,
        memo: `${streak}일 연속 보너스`,
        at: now,
      }))
    )
      bonus = bonusAmount;

    return {
      earned,
      bonus,
      multiplier,
      streak,
      balance: await balanceOf(userId, conn),
    };
  });
}
