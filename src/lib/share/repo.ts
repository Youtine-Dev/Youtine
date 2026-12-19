/**
 * 루틴 공유 읽기: **서버 전용**(DB 접속). 공개 조회 라우트와 공유 페이지(서버 컴포넌트)가 같이 쓴다.
 * ⛔ 클라이언트에서 import 하지 말 것(`@/lib/db/pool` 이 접속 정보를 읽는다).
 */

import type { SharedRoutine, SharedStep } from "@/api/shares";
import { FOLLOW_PREFIX, followCode } from "@/lib/share/code";
import { LIMITS } from "@/lib/db/input";
import { selectRows } from "@/lib/db/pool";
import { strArray } from "@/lib/db/rows";

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? { ...value } : null;

/**
 * 스냅샷 JSON → 단계. 저장 때 루틴과 같은 검증을 거친 값이지만 JSON 컬럼이라 다시 좁힌다.
 * 하나라도 깨졌으면 null: 단계가 빠진 루틴을 담게 하지 않는다.
 */
export function narrowSharedSteps(value: unknown): SharedStep[] | null {
  let raw: unknown = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > LIMITS.steps)
    return null;
  const steps: SharedStep[] = [];
  for (const item of raw) {
    const r = record(item);
    const routineName =
      typeof r?.routineName === "string" ? r.routineName.trim() : "";
    const estimatedTime = Number(r?.estimatedTime ?? 0);
    if (
      !r ||
      !routineName ||
      routineName.length > LIMITS.routineName ||
      !Number.isInteger(estimatedTime) ||
      estimatedTime < 0 ||
      estimatedTime > LIMITS.estimatedTime
    )
      return null;
    steps.push({
      routineName,
      estimatedTime,
      usingProduct: strArray(r.usingProduct),
      howToUse: strArray(r.howToUse),
      tips: strArray(r.tips),
      warning: strArray(r.warning),
    });
  }
  return steps;
}

/** 공유 행(철회 안 된 것). 없거나 깨졌으면 null: 공개 응답은 둘을 구분하지 않는다(같은 404). */
export async function findShare(code: string) {
  const [row] = await selectRows(
    `SELECT code, user_id, routine_id, creator_name, name, time_slot, summary, steps, copies, featured
       FROM routine_shares WHERE code = ? AND revoked_at IS NULL`,
    [code],
  );
  const r = record(row);
  const steps = narrowSharedSteps(r?.steps);
  if (
    !r ||
    !steps ||
    typeof r.name !== "string" ||
    (r.time_slot !== "am" && r.time_slot !== "pm")
  )
    return null;
  return {
    code,
    userId: String(r.user_id),
    routineId: typeof r.routine_id === "string" ? r.routine_id : null,
    creatorName:
      typeof r.creator_name === "string" && r.creator_name
        ? r.creator_name
        : null,
    name: r.name,
    time: r.time_slot,
    summary: typeof r.summary === "string" ? r.summary : "",
    steps,
    copies: Number(r.copies) || 0,
    featured: Number(r.featured) === 1,
  } as const;
}

/**
 * 공개 응답: 보는 사람 기준 칸(내 공유인가, 이미 담았나)과 상점 링크를 붙인다.
 * 제품은 **이름이 정확히 같은** 상점 상품만 잇는다. 단계 제품은 AI 가 쓴 이름 문자열이라
 * 비슷한 이름으로 넘겨짚으면 다른 상품을 광고하게 된다.
 */
export async function sharedRoutineFor(
  code: string,
  viewerId: string,
): Promise<SharedRoutine | null> {
  const share = await findShare(code);
  if (!share) return null;

  const names = [...new Set(share.steps.flatMap((step) => step.usingProduct))];
  const [linkRows, savedRows] = await Promise.all([
    names.length > 0
      ? selectRows(
          `SELECT p.name, s.product_id FROM store_items s JOIN products p ON p.id = s.product_id
            WHERE s.active = 1 AND p.name IN (${names.map(() => "?").join(",")})`,
          names,
        )
      : Promise.resolve([]),
    selectRows(
      "SELECT id, `condition` FROM routines WHERE user_id = ? AND `condition` LIKE ?",
      [viewerId, `${FOLLOW_PREFIX}%`],
    ),
  ]);
  const storeLinks: Record<string, string> = {};
  for (const row of linkRows) {
    const r = record(row);
    if (typeof r?.name === "string" && typeof r.product_id === "string")
      storeLinks[r.name] = r.product_id;
  }
  const saved = savedRows
    .map(record)
    .find((r) => r && followCode(String(r.condition)) === code);

  return {
    code,
    creatorName: share.creatorName,
    name: share.name,
    time: share.time,
    summary: share.summary,
    steps: share.steps,
    copies: share.copies,
    featured: share.featured,
    mine: share.userId === viewerId,
    savedRoutineId: saved ? String(saved.id) : null,
    storeLinks,
  };
}
