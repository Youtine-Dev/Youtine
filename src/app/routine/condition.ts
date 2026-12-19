import {
  FOLLOW_PREFIX,
  newShareCode,
  normalizeShareCode,
} from "@/lib/share/code";

/**
 * 루틴의 성격 — `Routine.condition` 에 들어가는 값.
 *
 * ⭐ **표시용 라벨이 아니라 저장 단위다.** `PUT /api/routines` 가 이 값 단위로 교체하므로
 *    기본 루틴을 다시 만들어도 내 루틴은 그대로 남는다.
 *
 * 고민 문장을 그대로 넣지 않는 이유가 둘 있다:
 *  1. 고민을 고칠 때마다 새 조건이 생겨 **낡은 루틴이 계속 쌓인다** — 지울 방법도 없다.
 *  2. `LIMITS.condition` 이 60자다. 넘으면 서버가 그 루틴을 거부한다.
 * (내 루틴은 그래서 고민 문장이 아니라 `내 루틴:<난수>` 로 세트를 가르고, 세트마다 지울 수 있다.)
 *
 * 고민 내용은 `condition` 이 아니라 프로필(`skin_profiles.wonder`)이 들고 있다.
 */
export const ROUTINE_CONDITION = {
  /** 기본 루틴. 기존 데이터·서버 기본값이 전부 이 값이라 바꾸지 않는다. */
  basic: "평소",
  /**
   * ⚠️ 옛 '기타 루틴' 한 세트의 저장값: 그대로 둔다(바꾸면 기존 사용자의 루틴이 어느 칸에도 안 잡힌다).
   * 2026-12-02 부터는 '내 루틴'의 한 세트로 보인다. 새로 만드는 세트는 `newMineCondition()`.
   */
  focus: "고민 집중",
} as const;

/**
 * '내 루틴' 세트 저장값 접두사(사용자 요청 2026-12-02 "기타 루틴을 내 루틴으로, 무한 생성").
 * 만들 때마다 새 저장 단위라 이전 세트를 덮지 않고 쌓인다. 다시 만들기·지우기는 세트 단위다.
 */
export const MINE_PREFIX = "내 루틴:";

/** 새 '내 루틴' 세트의 저장값: 40비트 난수(공유 코드와 같은 문자)라 세트끼리 겹치지 않는다. */
export function newMineCondition(): string {
  return `${MINE_PREFIX}${newShareCode()}`;
}

/**
 * 주소(`/routine/new?set=`)로 받은 값이 내 루틴 세트 저장값 **그대로**인가: 옛 `고민 집중`, 또는 `newMineCondition` 이
 * 만든 모양. 접두사만 보면 손으로 고친 값이 통과한다(2026-12-04 리뷰): 60자를 넘으면 AI 생성(약 90초) 뒤 저장이 400 으로
 * 막히고, 소문자·앞뒤 공백 변형은 교체 안내 없이 기존 세트를 덮는다(서버가 공백을 지우고, DB 비교가 대소문자를 가리지
 * 않는다: `utf8mb4_unicode_ci`).
 */
export function isMineSetValue(value: string): boolean {
  if (value === ROUTINE_CONDITION.focus) return true;
  if (!value.startsWith(MINE_PREFIX)) return false;
  const code = value.slice(MINE_PREFIX.length);
  return normalizeShareCode(code) === code;
}

/**
 * 화면 표시용 라벨: 저장값이 아니라 칸 이름("내 루틴"·"따라 하는 루틴")을 보인다.
 * 옛 저장값 "고민 집중"도 '내 루틴'이다.
 */
export function conditionLabel(condition: string): string {
  if (isFollowRoutine(condition)) return "따라 하는 루틴";
  return isFocusRoutine(condition) ? "내 루틴" : condition;
}

/**
 * '내 루틴'인가(옛 이름 기타 루틴·고민 집중: 함수 이름은 그때 그대로다).
 *
 * 기본 쪽을 `=== "평소"` 로 판정하지 않는다 — localStorage 에서 옮겨온 데이터에
 * 다른 조건이 들어 있을 수 있고, 그것들이 어느 그룹에도 안 뜨면 사라진 것처럼 보인다.
 */
export function isFocusRoutine(condition: string): boolean {
  return (
    condition === ROUTINE_CONDITION.focus || condition.startsWith(MINE_PREFIX)
  );
}

/**
 * 공유 링크로 담은 루틴인가: `따라 하기:<공유 코드>`(014). 공유마다 저장 단위가 따로라 하나씩 지운다.
 * 기본 루틴이 아니다. 주간 달성률 분모·홈 제안의 기본 세트에서 빠진다(사용자 결정 2026-12-02).
 * 내가 만든 루틴(기본·내 루틴)이 하나도 없을 때만 `dailySet` 이 기준으로 대신 쓴다(분모 0 → '루틴 없음' 방지).
 */
export function isFollowRoutine(condition: string): boolean {
  return condition.startsWith(FOLLOW_PREFIX);
}

/** '따라 하는 루틴' 칸의 최대 개수(사용자 결정 2026-12-02 기본값). 내 루틴은 상한이 없다. */
export const FOLLOW_LIMIT = 5;

/** 기본 루틴: 내 루틴·따라 하는 루틴이 아닌 것(옮겨온 옛 조건도 여기 든다. 위 주석). */
export function isBasicRoutine(condition: string): boolean {
  return !isFocusRoutine(condition) && !isFollowRoutine(condition);
}
