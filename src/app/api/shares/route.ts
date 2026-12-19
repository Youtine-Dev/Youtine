/**
 * POST /api/shares: 내 루틴 하나를 공유한다(014). 본문 `{ routineId, creatorName? }` → `{ code }`.
 *
 * **공유 시점 스냅샷**(결정 Q6)이다. 같은 루틴을 다시 공유하면 진행 중인 공유의 **같은 코드**를 지금
 * 내용으로 갱신한다. 퍼진 링크가 그대로 새 내용을 보인다. 철회한 뒤 다시 공유하면 새 코드다.
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { optionalText, readJsonObject, text } from "@/lib/db/input";
import {
  dbErrorResponse,
  ensureUser,
  selectRows,
  withTransaction,
} from "@/lib/db/pool";
import { groupSteps } from "@/lib/db/rows";
import { newShareCode } from "@/lib/share/code";

export const runtime = "nodejs";

/** 공유 화면에 '@이름의 루틴'으로 보인다. `routine_shares.creator_name` VARCHAR(20) */
const MAX_CREATOR_NAME = 20;

const bad = (message: string) => Response.json({ message }, { status: 400 });

/** MariaDB 1062 ER_DUP_ENTRY: 40비트 코드라 사실상 없지만 나면 새 코드로 다시 넣는다. */
const isDuplicate = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "errno" in error &&
  error.errno === 1062;

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) return bad("JSON 객체 본문이 아닙니다.");
  const routineId = text(body.routineId, 36);
  if (!routineId) return bad("routineId 가 필요합니다.");
  const creatorName = optionalText(body.creatorName, MAX_CREATOR_NAME);
  if (creatorName === null)
    return bad(`이름은 ${MAX_CREATOR_NAME}자 이하로 적어 주세요.`);

  try {
    const userId = await currentUserId();
    const [routine] = await selectRows(
      "SELECT id, name, time_slot, summary FROM routines WHERE id = ? AND user_id = ?",
      [routineId, userId],
    );
    // 남의 루틴 id 도 같은 404: 있는지조차 알려 주지 않는다.
    if (typeof routine !== "object" || routine === null)
      return Response.json(
        { message: "루틴을 찾지 못했어요." },
        { status: 404 },
      );
    const r: Record<string, unknown> = { ...routine };

    const stepRows = await selectRows(
      `SELECT routine_id, id, routine_name, estimated_time,
              using_product, how_to_use, tips, warning
         FROM routine_steps WHERE routine_id = ? ORDER BY seq`,
      [routineId],
    );
    // 받는 쪽이 새 id 로 저장한다. 내 단계 id 는 싣지 않는다.
    const steps = (groupSteps(stepRows).get(routineId) ?? []).map(
      ({ id: _id, ...step }) => step,
    );
    if (steps.length === 0) return bad("단계가 없는 루틴은 공유할 수 없어요.");

    const values = [
      creatorName ?? null,
      String(r.name),
      String(r.time_slot),
      typeof r.summary === "string" ? r.summary : "",
      JSON.stringify(steps),
    ];
    const code = await withTransaction(async (conn) => {
      await ensureUser(userId, conn);
      const [found] = await conn.execute(
        `SELECT code FROM routine_shares
          WHERE user_id = ? AND routine_id = ? AND revoked_at IS NULL LIMIT 1`,
        [userId, routineId],
      );
      const existing = Array.isArray(found) ? found[0] : undefined;
      if (
        typeof existing === "object" &&
        existing !== null &&
        "code" in existing
      ) {
        const current = String(existing.code);
        await conn.execute(
          `UPDATE routine_shares
              SET creator_name = ?, name = ?, time_slot = ?, summary = ?, steps = ?
            WHERE code = ?`,
          [...values, current],
        );
        return current;
      }
      for (let attempt = 0; ; attempt++) {
        const next = newShareCode();
        try {
          await conn.execute(
            `INSERT INTO routine_shares
               (code, user_id, routine_id, creator_name, name, time_slot, summary, steps)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [next, userId, routineId, ...values],
          );
          return next;
        } catch (error) {
          if (!isDuplicate(error) || attempt >= 2) throw error;
        }
      }
    });
    return Response.json({ code }, { status: 201 });
  } catch (error) {
    return dbErrorResponse("api/shares POST", error);
  }
}
