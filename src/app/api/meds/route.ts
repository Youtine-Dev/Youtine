/**
 * 내 바르는 약 — `user_medications`(013). 계획서 2026-11-18-store-meds-notify P4(요청 11).
 *
 *  - GET            내 약 목록(등록순)
 *  - POST           등록 → `{ id }`
 *  - PATCH          수정 — **행 전체를 덮는다**(화면이 늘 전부 보낸다). `{ id, ...값 }`
 *  - DELETE ?id=    삭제
 *
 * ⛔ 이름·성분·의사 지침만 저장한다. 효능·용법 문구를 받지도 저장하지도 않는다(사용자 결정 2026-11-18).
 */

import {
  MED_LIMITS,
  MED_POSITIONS,
  RX_OTC,
  type Medication,
  type MedicationInput,
} from "@/api/meds";
import { currentUserId } from "@/lib/auth/anonUser";
import {
  dbErrorResponse,
  ensureUser,
  execute,
  selectRows,
} from "@/lib/db/pool";
import { optionalText, readJsonObject, text, textArray } from "@/lib/db/input";
import { strArray } from "@/lib/db/rows";

export const runtime = "nodejs";

const COLUMNS = `id, condition_name, drug_name, rx_otc, item_seq, ingredients,
  use_am, use_pm, position, instructions,
  DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
  DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, active`;

const bad = (message: string) => Response.json({ message }, { status: 400 });

function pick<T extends string>(list: readonly T[], value: unknown): T | null {
  return list.find((item) => item === value) ?? null;
}

const nullableText = (value: unknown) =>
  typeof value === "string" && value ? value : null;

/** DB 행 → Medication. 모양이 어긋난 행은 버린다(`as` 로 단정하지 않는다). */
function toMedication(row: unknown): Medication | null {
  if (typeof row !== "object" || row === null) return null;
  const r: Record<string, unknown> = { ...row };
  const position = pick(MED_POSITIONS, r.position);
  const rxOtc = pick(RX_OTC, r.rx_otc);
  if (typeof r.id !== "string" || typeof r.drug_name !== "string") return null;
  if (!position || !rxOtc) return null;

  return {
    id: r.id,
    conditionName: nullableText(r.condition_name),
    drugName: r.drug_name,
    rxOtc,
    itemSeq: nullableText(r.item_seq),
    // mysql2 가 JSON 컬럼을 배열로 파싱해 준다 — 문자열만 받으면 늘 [] 였다(P4 검토 확정).
    ingredients: strArray(r.ingredients),
    useAm: Number(r.use_am) === 1,
    usePm: Number(r.use_pm) === 1,
    position,
    instructions: nullableText(r.instructions),
    startDate: nullableText(r.start_date),
    endDate: nullableText(r.end_date),
    active: Number(r.active) === 1,
  };
}

/** `YYYY-MM-DD` 이고 실제 있는 날인가. 빈 값은 `null`(제한 없음), 잘못된 값은 `undefined`(거부). */
function day(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  // 2026-02-30 → 03-02 처럼 넘어가는 날을 막는다.
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

/** 본문 → 저장할 값. 틀리면 사용자에게 보일 사유 문자열. 조용히 자르지 않는다. */
function narrowInput(body: Record<string, unknown>): MedicationInput | string {
  const drugName = text(body.drugName, MED_LIMITS.drugName);
  if (!drugName)
    return `약 이름은 ${MED_LIMITS.drugName}자 이하로 적어 주세요.`;

  const conditionName = optionalText(body.conditionName, MED_LIMITS.condition);
  if (conditionName === null)
    return `질환은 ${MED_LIMITS.condition}자 이하로 적어 주세요.`;

  const rxOtc = pick(RX_OTC, body.rxOtc ?? "unknown");
  if (!rxOtc) return "전문·일반 구분이 올바르지 않습니다.";

  const itemSeq = optionalText(body.itemSeq, MED_LIMITS.itemSeq);
  if (itemSeq === null || (itemSeq && !/^[0-9A-Za-z]+$/.test(itemSeq)))
    return "품목기준코드가 올바르지 않습니다.";

  const ingredients = textArray(body.ingredients ?? [], {
    maxItems: MED_LIMITS.ingredients,
    maxLength: MED_LIMITS.ingredientLength,
  });
  if (!ingredients) return "성분 목록이 올바르지 않습니다.";

  if (typeof body.useAm !== "boolean" || typeof body.usePm !== "boolean")
    return "아침·저녁 여부가 필요합니다.";
  // 둘 다 끄면 어느 루틴에도 안 나온다 — 쉬게 하려면 active 를 끈다.
  if (!body.useAm && !body.usePm) return "아침·저녁 중 하나는 골라 주세요.";

  const position = pick(MED_POSITIONS, body.position ?? "last");
  if (!position) return "넣을 위치가 올바르지 않습니다.";

  const instructions = optionalText(body.instructions, MED_LIMITS.instructions);
  if (instructions === null)
    return `의사 지침은 ${MED_LIMITS.instructions}자 이하로 적어 주세요.`;

  const startDate = day(body.startDate);
  const endDate = day(body.endDate);
  if (startDate === undefined || endDate === undefined)
    return "기간 날짜가 올바르지 않습니다.";
  if (startDate && endDate && startDate > endDate)
    return "끝나는 날이 시작일보다 앞서요.";

  if (body.active !== undefined && typeof body.active !== "boolean")
    return "active 는 true/false 여야 합니다.";

  return {
    drugName,
    conditionName: conditionName ?? null,
    rxOtc,
    itemSeq: itemSeq ?? null,
    ingredients,
    useAm: body.useAm,
    usePm: body.usePm,
    position,
    instructions: instructions ?? null,
    startDate,
    endDate,
    active: body.active ?? true,
  };
}

/** INSERT·UPDATE 공통 값 순서 — 아래 SQL 의 칸 순서와 같다. */
const values = (m: MedicationInput) => [
  m.conditionName,
  m.drugName,
  m.rxOtc,
  m.itemSeq,
  m.ingredients.length > 0 ? JSON.stringify(m.ingredients) : null,
  m.useAm ? 1 : 0,
  m.usePm ? 1 : 0,
  m.position,
  m.instructions,
  m.startDate,
  m.endDate,
  m.active ? 1 : 0,
];

export async function GET() {
  try {
    const rows = await selectRows(
      `SELECT ${COLUMNS} FROM user_medications
        WHERE user_id = ? ORDER BY created_at, id`,
      [await currentUserId()],
    );
    return Response.json(rows.map(toMedication).filter((m) => m !== null));
  } catch (error) {
    return dbErrorResponse("api/meds GET", error);
  }
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) return bad("JSON 객체 본문이 아닙니다.");
  const input = narrowInput(body);
  if (typeof input === "string") return bad(input);

  try {
    const userId = await currentUserId();
    await ensureUser(userId);

    // ponytail: 세기 → 넣기 사이 경합은 막지 않는다(한 사람이 동시에 21번째를 두 번 넣을 일).
    const [count] = await selectRows(
      "SELECT COUNT(*) AS n FROM user_medications WHERE user_id = ?",
      [userId],
    );
    const n =
      typeof count === "object" && count !== null && "n" in count
        ? Number(count.n)
        : 0;
    if (n >= MED_LIMITS.perUser)
      return bad(`약은 ${MED_LIMITS.perUser}개까지 등록할 수 있어요.`);

    const id = crypto.randomUUID();
    await execute(
      `INSERT INTO user_medications
         (id, user_id, condition_name, drug_name, rx_otc, item_seq, ingredients,
          use_am, use_pm, position, instructions, start_date, end_date, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, ...values(input)],
    );
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    return dbErrorResponse("api/meds POST", error);
  }
}

export async function PATCH(request: Request) {
  const body = await readJsonObject(request);
  if (!body) return bad("JSON 객체 본문이 아닙니다.");
  const id = text(body.id, 36);
  if (!id) return bad("id 가 필요합니다.");
  const input = narrowInput(body);
  if (typeof input === "string") return bad(input);

  try {
    // 풀이 FOUND_ROWS 로 붙어 같은 값으로 덮어도 1 — 0 은 "내 약이 아님"뿐이다.
    const changed = await execute(
      `UPDATE user_medications SET
         condition_name = ?, drug_name = ?, rx_otc = ?, item_seq = ?, ingredients = ?,
         use_am = ?, use_pm = ?, position = ?, instructions = ?,
         start_date = ?, end_date = ?, active = ?
       WHERE id = ? AND user_id = ?`,
      [...values(input), id, await currentUserId()],
    );
    if (changed === 0)
      return Response.json({ message: "없는 약이에요." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    return dbErrorResponse("api/meds PATCH", error);
  }
}

export async function DELETE(request: Request) {
  const id = text(new URL(request.url).searchParams.get("id"), 36);
  if (!id) return bad("id 가 필요합니다.");

  try {
    const removed = await execute(
      "DELETE FROM user_medications WHERE id = ? AND user_id = ?",
      [id, await currentUserId()],
    );
    if (removed === 0)
      return Response.json({ message: "없는 약이에요." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    return dbErrorResponse("api/meds DELETE", error);
  }
}
