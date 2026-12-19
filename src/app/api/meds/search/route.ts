/**
 * GET /api/meds/search?q= — 식약처 의약품 제품 허가정보(data.go.kr 15095677) 품목명 검색.
 *
 * 인증키(`MFDS_API_KEY`)가 없으면 `{ available: false }` — 화면은 검색을 숨기고 직접 입력만 보인다.
 * 가짜 결과를 만들지 않는다(사용자 결정 2026-11-18).
 *
 * ⛔ 돌려주는 건 **품목명·업체·전문/일반·품목기준코드·주성분 이름**뿐이다. 응답에 다른 필드가 있어도
 *    버린다 — 효능·효과·용법을 보여 주지 않는다(약사법 제68조⑥, 식약처 정보제공 가이드라인).
 *
 * ⚠️ 키 없이 만들었다 — 실제 응답 모양은 **미확인**이다. 스웨거(목록 응답 필드)만 보고 짰고,
 *    값은 전부 `unknown` 으로 받아 좁힌다. 키가 오면 한 번 불러 `extractRows`·`ingredientNames` 를 확인할 것.
 */

import type { MedSearchItem, RxOtc } from "@/api/meds";
import { serverEnv } from "@/lib/env";
import { isTopical } from "@/lib/meds/topical";

export const runtime = "nodejs";

const ENDPOINT =
  "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService08/getDrugPrdtPrmsnInq08";
const TIMEOUT_MS = 8_000;
/** 받아 온 뒤 외용제만 거르므로 넉넉히 받는다. */
const FETCH_ROWS = 50;
const MAX_ITEMS = 10;
const MAX_QUERY = 40;

/** 같은 검색어는 10분 동안 다시 묻지 않는다. 개수 상한은 메모리 단조 증가 방지. */
const CACHE_MS = 10 * 60_000;
const CACHE_MAX = 300;
/**
 * 바깥으로 나가는 호출 상한(전역). 개발 계정은 **하루 10,000건** — 분당 상한만으로는 못 지킨다
 * (60/분 = 86,400/일, P4 검토 확정). 그래서 하루 상한을 따로 두고 여유를 남긴다.
 * 쿠키는 공짜라 사용자별 상한은 우회되므로 전역으로 센다(한 사람이 분당 칸을 다 써도 하루 몫은 지켜진다).
 * ponytail: 프로세스 로컬 — 인스턴스가 늘면 공유 저장소로.
 */
const CALLS_PER_MINUTE = 60;
const CALLS_PER_DAY = 8_000;

const globalForMeds = globalThis as typeof globalThis & {
  __alMedsCache?: Map<string, { at: number; items: MedSearchItem[] }>;
  __alMedsCalls?: number[];
  __alMedsDay?: { day: string; count: number };
};

/** data.go.kr 일 한도는 한국 날짜로 끊긴다고 보고 서울 날짜로 센다(미확인 — 다르면 하루 상한만 조금 어긋난다). */
const seoulDay = (now: number) =>
  new Date(now).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

const str = (value: unknown) =>
  typeof value === "string"
    ? value.trim()
    : typeof value === "number"
      ? String(value)
      : "";

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? { ...value }
    : null;
}

/**
 * 응답 → 행 배열. data.go.kr 의 JSON 은 서비스마다 `body.items` 가 배열이거나
 * `{ item: [...] }`·`{ item: {...} }` 로 온다(이 API 가 어느 쪽인지 미확인) — 셋 다 받는다.
 * 결과 코드가 있고 '00'이 아니면 실패로 본다.
 */
function extractRows(payload: unknown): unknown[] | null {
  const root = record(payload);
  const header = record(root?.header);
  if (header && "resultCode" in header && str(header.resultCode) !== "00")
    return null;
  const body = record(root?.body);
  if (!body) return null;
  const items = body.items;
  if (Array.isArray(items)) return items;
  if (items === "" || items === null || items === undefined) return [];
  const item = record(items)?.item;
  if (Array.isArray(item)) return item;
  return record(item) ? [item] : [];
}

/**
 * 주성분 문자열 → 이름 배열. 구분자·코드 표기는 미확인이라 흔한 모양을 다 받는다:
 * "A/B", "A, B", "[M040702]A" — 코드 괄호를 떼고 자른다.
 */
function ingredientNames(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[/|,;]/)
        .map((part) => part.replace(/^\s*\[[^\]]*\]\s*/, "").trim())
        .filter((part) => part.length > 0 && part.length <= 100),
    ),
  ].slice(0, 20);
}

function rxOtcOf(raw: string): RxOtc {
  if (raw.includes("전문")) return "rx";
  if (raw.includes("일반")) return "otc";
  return "unknown";
}

function toItem(row: unknown): MedSearchItem | null {
  const r = record(row);
  if (!r) return null;
  const itemSeq = str(r.ITEM_SEQ);
  const itemName = str(r.ITEM_NAME);
  if (!/^[0-9A-Za-z]{1,20}$/.test(itemSeq) || !itemName) return null;
  if (itemName.length > 120) return null;
  // 취소·취하된 품목은 뺀다 — 같은 이름이 여러 줄 나오는 원인이기도 하다.
  if (
    str(r.CANCEL_DATE) ||
    (str(r.CANCEL_NAME) && str(r.CANCEL_NAME) !== "정상")
  )
    return null;
  if (!isTopical(itemName, str(r.PRDUCT_TYPE))) return null;
  return {
    itemSeq,
    itemName,
    company: str(r.ENTP_NAME).slice(0, 120),
    rxOtc: rxOtcOf(str(r.SPCLTY_PBLC)),
    ingredients: ingredientNames(str(r.ITEM_INGR_NAME)),
  };
}

/** 지난 1분·오늘 호출 수를 넘었으면 false. 넘지 않았으면 이번 호출을 센다. */
function takeCallSlot(now: number): boolean {
  const day = seoulDay(now);
  const today =
    globalForMeds.__alMedsDay?.day === day
      ? globalForMeds.__alMedsDay
      : { day, count: 0 };
  globalForMeds.__alMedsDay = today;
  const calls = (globalForMeds.__alMedsCalls ?? []).filter(
    (at) => now - at < 60_000,
  );
  globalForMeds.__alMedsCalls = calls;
  if (calls.length >= CALLS_PER_MINUTE || today.count >= CALLS_PER_DAY)
    return false;
  calls.push(now);
  today.count++;
  return true;
}

export async function GET(request: Request) {
  const key = serverEnv.mfdsApiKey;
  if (!key) return Response.json({ available: false, items: [] });

  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  // 빈 검색어 = "검색을 쓸 수 있나"만 묻는 호출(화면이 검색칸을 그릴지 정한다).
  if (!query) return Response.json({ available: true, items: [] });
  if (query.length < 2 || query.length > MAX_QUERY) {
    return Response.json(
      { message: `검색어는 2~${MAX_QUERY}자로 적어 주세요.` },
      { status: 400 },
    );
  }

  const cache = (globalForMeds.__alMedsCache ??= new Map());
  const now = Date.now();
  const hit = cache.get(query);
  if (hit && now - hit.at < CACHE_MS)
    return Response.json({ available: true, items: hit.items });

  if (!takeCallSlot(now)) {
    return Response.json(
      { message: "검색이 많아요. 잠시 후 다시 시도해 주세요." },
      { status: 503, headers: { "Retry-After": "30" } },
    );
  }

  const url = new URL(ENDPOINT);
  url.search = new URLSearchParams({
    serviceKey: key,
    type: "json",
    item_name: query,
    pageNo: "1",
    numOfRows: String(FETCH_ROWS),
  }).toString();

  let rows: unknown[] | null = null;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    // 키 오류는 JSON 이 아니라 XML 로 온다는 보고가 있다(미확인) — JSON 이 아니면 실패로 친다.
    const payload: unknown = response.ok
      ? await response.json().catch(() => null)
      : null;
    rows = extractRows(payload);
    if (!rows)
      console.error(
        `[api/meds/search] 식약처 응답을 읽지 못함 (HTTP ${response.status})`,
      );
  } catch (error) {
    // ⛔ 오류 객체에 요청 URL(=인증키)이 실릴 수 있어 이름만 남긴다.
    console.error(
      "[api/meds/search] 식약처 호출 실패:",
      error instanceof Error ? error.name : "unknown",
    );
  }
  if (!rows) {
    return Response.json(
      { message: "약 검색을 지금 쓸 수 없어요. 이름을 직접 적어 주세요." },
      { status: 502 },
    );
  }

  const seen = new Set<string>();
  const items = rows
    .map(toItem)
    .filter((item): item is MedSearchItem => {
      if (!item || seen.has(item.itemSeq)) return false;
      seen.add(item.itemSeq);
      return true;
    })
    .slice(0, MAX_ITEMS);

  if (cache.size >= CACHE_MAX) {
    // Map 은 넣은 순서를 지킨다 — 가장 오래된 것부터 버린다.
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(query, { at: now, items });

  return Response.json({ available: true, items });
}
