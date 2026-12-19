/**
 * POST /api/shares/<코드>/import: 공유 루틴을 내 '따라 하는 루틴'에 담는다(사용자 결정 2026-12-02).
 *
 * 저장 단위는 `condition = '따라 하기:<코드>'`: 공유마다 따로라 하나씩 지울 수 있고, 다시 담으면 그 공유만
 * 지금 스냅샷으로 바뀐다(루틴 id 는 유지: 수행 기록이 이어진다). 기본 루틴·내 루틴은 건드리지 않는다.
 * 담은 수(`copies`)는 그 사람이 처음 담을 때만, 공유한 본인은 세지 않는다.
 */

import { FOLLOW_LIMIT } from "@/app/routine/condition";
import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, ensureUser, withTransaction } from "@/lib/db/pool";
import { FOLLOW_PREFIX, normalizeShareCode } from "@/lib/share/code";
import { findShare } from "@/lib/share/repo";

export const runtime = "nodejs";

const rowsOf = (result: unknown): Record<string, unknown>[] =>
  (Array.isArray(result) ? result : [])
    .filter((row): row is object => typeof row === "object" && row !== null)
    .map((row) => ({ ...row }));

export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/shares/[code]/import">,
) {
  const code = normalizeShareCode((await ctx.params).code);
  const missing = Response.json(
    { message: "없거나 공유가 끝난 루틴이에요." },
    { status: 404 },
  );
  if (!code) return missing;

  try {
    const share = await findShare(code);
    if (!share) return missing;
    const userId = await currentUserId();
    const condition = `${FOLLOW_PREFIX}${code}`;

    const result = await withTransaction(async (conn) => {
      await ensureUser(userId, conn);
      const [mineResult] = await conn.execute(
        "SELECT id, created_at, `condition` FROM routines WHERE user_id = ? AND `condition` LIKE ?",
        [userId, `${FOLLOW_PREFIX}%`],
      );
      const followed = rowsOf(mineResult);
      const previous = followed.find((row) => row.condition === condition);
      const others = new Set(
        followed
          .filter((row) => row.condition !== condition)
          .map((row) => row.condition),
      );
      if (!previous && others.size >= FOLLOW_LIMIT) return "full" as const;

      // 다시 담기면 같은 id·생성일을 유지한다(편집 저장과 같은 규칙: 기록·달성률이 이어진다).
      const routineId =
        typeof previous?.id === "string" ? previous.id : crypto.randomUUID();
      const createdAt =
        previous?.created_at instanceof Date ? previous.created_at : null;
      await conn.execute(
        "DELETE FROM routines WHERE user_id = ? AND `condition` = ?",
        [userId, condition],
      );
      await conn.execute(
        `INSERT INTO routines (id, user_id, name, \`condition\`, time_slot, summary, created_at)
         VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
        [
          routineId,
          userId,
          share.name,
          condition,
          share.time,
          share.summary,
          createdAt,
        ],
      );
      for (const [index, step] of share.steps.entries()) {
        await conn.execute(
          `INSERT INTO routine_steps
             (id, routine_id, seq, routine_name, estimated_time,
              using_product, how_to_use, tips, warning)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            routineId,
            index,
            step.routineName,
            step.estimatedTime,
            JSON.stringify(step.usingProduct),
            JSON.stringify(step.howToUse),
            JSON.stringify(step.tips),
            JSON.stringify(step.warning),
          ],
        );
      }
      if (!previous && share.userId !== userId) {
        await conn.execute(
          "UPDATE routine_shares SET copies = copies + 1 WHERE code = ?",
          [code],
        );
      }
      return routineId;
    });

    if (result === "full") {
      return Response.json(
        {
          message: `따라 하는 루틴은 ${FOLLOW_LIMIT}개까지예요. 하나를 지우고 다시 담아 주세요.`,
        },
        { status: 409 },
      );
    }
    return Response.json({ routineId: result }, { status: 201 });
  } catch (error) {
    return dbErrorResponse("api/shares/[code]/import POST", error);
  }
}
