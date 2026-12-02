/**
 * 홈 캐릭터 '유틴'(고양이)의 상태 판정 — 순수 함수. 화면은 `YoutineCat` 이 그린다.
 *
 * 씻은 시각 = **가장 최근 루틴 수행 기록**의 종료 시각(아침·저녁·기타 무관 — 기본값, 계획서 Q1).
 * 거기서 4시간마다 한 단계씩 더러워진다(0 깨끗 … 4 엉망, 16시간부터 최대).
 */

export const DIRT_STEP_HOURS = 4;
export const MAX_DIRT = 4;

const HOUR_MS = 3_600_000;

/** 가장 최근 수행 기록의 종료 시각(ms). 기록이 없거나 시각이 깨졌으면 null. */
export function lastWashedAt(
  runs: readonly { finishedAt: string }[],
): number | null {
  let latest: number | null = null;
  for (const run of runs) {
    const at = Date.parse(run.finishedAt);
    if (Number.isFinite(at) && (latest === null || at > latest)) latest = at;
  }
  return latest;
}

/**
 * 더러움 단계 0–4. 기록이 없으면 깨끗한 상태로 시작한다 — 첫 방문자에게 처음부터
 * 엉망인 고양이를 보여 주면 안내가 아니라 꾸중이 된다.
 * 미래 시각(기기 시계가 틀림)도 0 — 음수 단계를 만들지 않는다.
 */
export function dirtLevel(washedAt: number | null, now: number): number {
  if (washedAt === null || now < washedAt) return 0;
  return Math.min(
    MAX_DIRT,
    Math.floor((now - washedAt) / HOUR_MS / DIRT_STEP_HOURS),
  );
}

/** 이 시간 안에 이만큼 누르면 화낸다. */
export const ANGRY_TAPS = 6;
export const ANGRY_WINDOW_MS = 2_500;

/** 이번 터치를 더하고 창 밖으로 밀려난 터치를 버린다. 길이가 `ANGRY_TAPS` 이상이면 화낼 때다. */
export function recentTaps(taps: readonly number[], now: number): number[] {
  return [...taps, now].filter((at) => now - at < ANGRY_WINDOW_MS);
}

/*
 * 밤(22시–6시 전, 기기 시각)에 쓰다듬으면 "잘 시간" 멘트(사용자 요청 2026-11-18).
 * 루틴 알림(P3)도 같은 판정을 쓴다 — 밤이 어디서 시작하는지가 두 군데서 갈리면 안 된다.
 */
export const NIGHT_START_HOUR = 22;
export const NIGHT_END_HOUR = 6;

export function isNight(hour: number): boolean {
  return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
}

/** 밤 + 아직 깨끗할 때 — 터치할 때마다 돌아가며 말한다. */
export const NIGHT_LINES = [
  "잘 시간이에요! 푹 자요",
  "쿨쿨… 꿀잠이 최고의 보습이에요",
  "자는 동안 피부가 쉬어요",
  "하암… 졸려요. 우리 같이 자요",
  "늦게 자면 피부가 푸석해져요",
];

/** 밤 + 더러울 때(2단계 이상) — 자기 전에 씻으라는 말이 먼저다. */
export const NIGHT_DIRTY_LINES = [
  "자기 전에 세수해요!",
  "씻고 자요! 저녁 루틴 해요",
];

/**
 * 고양이가 지금 할 말. 화남 > 기록 실패 > 밤 > 더러움 단계 순서다.
 * `tapIndex` 는 터치 횟수 — 밤 멘트를 돌려 쓰는 데만 쓴다(낮 멘트는 단계가 곧 메시지라 고정).
 */
export function catLine(input: {
  level: number;
  hour: number;
  tapIndex: number;
  angry: boolean;
  unknownRuns: boolean;
  dirtLines: readonly string[];
  angryLine: string;
}): string {
  if (input.angry) return input.angryLine;
  if (input.unknownRuns) return "안녕하세요!";
  if (isNight(input.hour)) {
    const lines = input.level >= 2 ? NIGHT_DIRTY_LINES : NIGHT_LINES;
    return lines[input.tapIndex % lines.length];
  }
  return input.dirtLines[input.level];
}
