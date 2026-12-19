/**
 * GET    /api/shares/<코드> 공유 루틴 공개 조회(로그인 없이). 철회·없는 코드는 같은 404.
 * DELETE /api/shares/<코드> 공유 철회(공유한 사람만). 이미 담은 사람의 복사본은 그대로다.
 *
 * 코드를 넘겨짚는 조회는 막지 않는다. 40비트 난수(1조 개 넘는 공간)라 넘겨짚어 찾을 수 없다(설계서 Part B).
 */

import { currentUserId } from "@/lib/auth/anonUser";
import { dbErrorResponse, execute } from "@/lib/db/pool";
import { normalizeShareCode } from "@/lib/share/code";
import { sharedRoutineFor } from "@/lib/share/repo";

export const runtime = "nodejs";

const notFound = () =>
  Response.json({ message: "없거나 공유가 끝난 루틴이에요." }, { status: 404 });

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/shares/[code]">,
) {
  const code = normalizeShareCode((await ctx.params).code);
  if (!code) return notFound();
  try {
    const shared = await sharedRoutineFor(code, await currentUserId());
    if (!shared) return notFound();
    // 보는 사람마다 다른 칸(mine·savedRoutineId)이 있어 캐시하지 않는다.
    return Response.json(shared, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return dbErrorResponse("api/shares/[code] GET", error);
  }
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/shares/[code]">,
) {
  const code = normalizeShareCode((await ctx.params).code);
  if (!code) return notFound();
  try {
    /*
     * 둘러보기에 걸린 공유(share_features)는 여기서 멈추지 않는다. 시연 크리에이터 id 가 공개 시드 파일에
     * 그대로 있어 쿠키를 그 값으로 바꾸면 '공유한 사람'이 된다. 걸린 공유는 운영에서 share_features 를 먼저 지운다.
     */
    const changed = await execute(
      `UPDATE routine_shares SET revoked_at = CURRENT_TIMESTAMP
        WHERE code = ? AND user_id = ? AND revoked_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM share_features f WHERE f.code = routine_shares.code)`,
      [code, await currentUserId()],
    );
    // 남의 공유를 지우려 해도 같은 404: 있는지조차 알려 주지 않는다.
    return changed > 0 ? Response.json({ ok: true }) : notFound();
  } catch (error) {
    return dbErrorResponse("api/shares/[code] DELETE", error);
  }
}
