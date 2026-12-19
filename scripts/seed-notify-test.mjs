#!/usr/bin/env node
/**
 * 루틴 알림 로컬 테스트 데이터 — **QA DB 전용**(요청 9).
 *
 * 하는 일(사용자 1명):
 *  1. 아침·저녁 루틴이 있으면 지난 7일 수행 기록을 넣는다. 시작 시각은 '지금 + 12분'(아침)·'+ 14분'(저녁)
 *     언저리(±2분) → 중앙값 − 10분 = **약 2분·4분 뒤에 루틴 알림**이 온다(스케줄러가 1분 주기라 최대 1분 늦음).
 *  2. 알림 설정을 켠다(enabled = 1, tz = Asia/Seoul).
 *  ⚠️ 다시 돌릴 수 있게 **그 사용자의 최근 8일 수행 기록과 하루치 루틴 알림을 지우고** 넣는다 — 운영 DB 에 쓰면
 *     실제 기록이 사라진다. 그래서 DB 이름에 `qa` 가 없으면 거부한다.
 *  ⚠️ 하루 경계가 04시라(src/lib/notify/routine.ts) 03:45–04:00 사이에 돌리면 알림이 안 온다.
 *
 * 실행(레포 루트, Git Bash) — 접속 정보는 환경변수로:
 *   DB_HOST=127.0.0.1 DB_PORT=3318 DB_NAME=youtine_qa DB_USER=qa DB_PASSWORD=<임의> \
 *     node scripts/seed-notify-test.mjs <userId>
 *
 * 알림을 받으려면 QA 서버에서 스케줄러가 돌아야 한다 — `next start`(프로덕션 모드)는 기본으로 돌고,
 * `next dev` 는 NOTIFY_SCHEDULER=on 이 필요하다. 브라우저에서 그 사용자 쿠키(al_uid)로 열면 알림함에 쌓인다.
 */

/* eslint-disable no-console -- CLI 스크립트라 콘솔 출력이 곧 결과다 */

import { createConnection } from "mysql2/promise";

const SLOTS = [
  { slot: "am", leadMin: 12 },
  { slot: "pm", leadMin: 14 },
];
/** 7일치 흔들림(분) — 정렬하면 가운데가 0 이라 중앙값이 정확히 '지금 + leadMin'. */
const JITTER = [-2, 1, 0, -1, 2, 1, -1];
const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

const userId = process.argv[2];
if (!userId || !/^[0-9a-f-]{36}$/.test(userId)) {
  console.error("사용법: node scripts/seed-notify-test.mjs <userId(UUID)>");
  process.exit(1);
}

const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
if (!DB_HOST || !DB_PORT || !DB_NAME || !DB_USER) {
  console.error(
    "DB_HOST·DB_PORT·DB_NAME·DB_USER(·DB_PASSWORD) 환경변수가 필요합니다.",
  );
  process.exit(1);
}
// 기록을 지우는 스크립트다 — 운영 DB 에 잘못 붙는 사고를 이름으로 막는다.
if (!/qa/i.test(DB_NAME)) {
  console.error(
    `⛔ DB_NAME(${DB_NAME})에 'qa' 가 없습니다. QA DB 에만 씁니다.`,
  );
  process.exit(1);
}

const conn = await createConnection({
  host: DB_HOST,
  port: Number(DB_PORT),
  database: DB_NAME,
  user: DB_USER,
  password: DB_PASSWORD,
  // 앱 풀과 같은 규칙 — DATETIME 은 UTC.
  timezone: "Z",
});

try {
  const [users] = await conn.execute("SELECT id FROM users WHERE id = ?", [
    userId,
  ]);
  if (users.length === 0) throw new Error(`사용자 ${userId} 가 없습니다.`);

  const now = Date.now();
  await conn.beginTransaction();

  await conn.execute(
    "DELETE FROM routine_runs WHERE user_id = ? AND started_at >= ?",
    [userId, new Date(now - 8 * DAY_MS)],
  );
  // 오늘 이미 보낸 루틴 알림이 있으면 dedupe 키에 막혀 다시 안 온다 — 같이 지운다.
  await conn.execute(
    "DELETE FROM notifications WHERE user_id = ? AND kind = 'routine' AND created_at >= ?",
    [userId, new Date(now - DAY_MS)],
  );

  const seoul = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  for (const { slot, leadMin } of SLOTS) {
    const [routines] = await conn.execute(
      "SELECT id FROM routines WHERE user_id = ? AND time_slot = ? ORDER BY created_at DESC LIMIT 1",
      [userId, slot],
    );
    if (routines.length === 0) {
      console.log(`- ${slot}: 루틴 없음 — 건너뜀`);
      continue;
    }
    const routineId = routines[0].id;
    const [steps] = await conn.execute(
      "SELECT id FROM routine_steps WHERE routine_id = ? ORDER BY seq",
      [routineId],
    );
    const stepIds = JSON.stringify(steps.map((step) => step.id));

    for (let day = 1; day <= 7; day += 1) {
      const startedAt = new Date(
        Math.floor(
          (now + (leadMin + JITTER[day - 1]) * MIN_MS - day * DAY_MS) / 1000,
        ) * 1000,
      );
      await conn.execute(
        `INSERT INTO routine_runs (id, user_id, routine_id, started_at, finished_at, completed_step_ids)
         VALUES (UUID(), ?, ?, ?, ?, ?)`,
        [
          userId,
          routineId,
          startedAt,
          new Date(startedAt.getTime() + 6 * MIN_MS),
          stepIds,
        ],
      );
    }
    const notifyAt = new Date(now + (leadMin - 10) * MIN_MS);
    console.log(
      `- ${slot}: 기록 7건 → 알림 예정 약 ${seoul.format(notifyAt)} (서울)`,
    );
  }

  await conn.execute(
    `INSERT INTO notification_prefs (user_id, enabled, tz) VALUES (?, 1, 'Asia/Seoul')
     ON DUPLICATE KEY UPDATE enabled = 1, tz = 'Asia/Seoul'`,
    [userId],
  );

  await conn.commit();
  console.log("✓ 알림 설정 켬(Asia/Seoul).");
} catch (error) {
  await conn.rollback().catch(() => {});
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await conn.end();
}
