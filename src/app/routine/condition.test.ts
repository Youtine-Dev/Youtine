import { describe, expect, it } from "vitest";

import {
  conditionLabel,
  isBasicRoutine,
  isFocusRoutine,
  isFollowRoutine,
  isMineSetValue,
  MINE_PREFIX,
  newMineCondition,
  ROUTINE_CONDITION,
} from "./condition";

// '기타 루틴'을 '내 루틴'으로 바꾸고 무한 생성(사용자 요청 2026-12-02)
describe("내 루틴 저장 단위", () => {
  it("새 세트마다 다른 저장값: 이전 세트를 덮지 않는다", () => {
    const made = new Set(Array.from({ length: 50 }, newMineCondition));
    expect(made.size).toBe(50);
    for (const condition of made) {
      expect(condition).toMatch(/^내 루틴:[0-9A-HJKMNP-TV-Z]{8}$/);
      // 서버 상한(LIMITS.condition 60자) 안
      expect(condition.length).toBeLessThanOrEqual(60);
    }
  });

  it("옛 '고민 집중'과 새 세트 모두 내 루틴이고, 기본 루틴이 아니다", () => {
    for (const condition of [ROUTINE_CONDITION.focus, newMineCondition()]) {
      expect(isFocusRoutine(condition)).toBe(true);
      expect(isBasicRoutine(condition)).toBe(false);
      expect(conditionLabel(condition)).toBe("내 루틴");
    }
  });

  it("주소로 받은 세트 값은 저장값 그대로일 때만 받는다. 손으로 고친 값은 새 세트 (2026-12-04)", () => {
    expect(isMineSetValue(newMineCondition())).toBe(true);
    expect(isMineSetValue("내 루틴:7K3P9QXM")).toBe(true);
    expect(isMineSetValue(ROUTINE_CONDITION.focus)).toBe(true);
    // DB 비교는 대소문자를 가리지 않고 서버는 공백을 지운다. 통과시키면 기존 세트를 안내 없이 덮는다
    expect(isMineSetValue("내 루틴:7k3p9qxm")).toBe(false);
    expect(isMineSetValue("내 루틴:7K3P9QXM ")).toBe(false);
    expect(isMineSetValue(`내 루틴:${"7K3P9QXM".repeat(8)}`)).toBe(false);
    expect(isMineSetValue(ROUTINE_CONDITION.basic)).toBe(false);
    expect(isMineSetValue("따라 하기:7K3P9QXM")).toBe(false);
  });

  it("기본·옮겨온 옛 조건은 기본, 받은 루틴은 따로", () => {
    expect(isBasicRoutine(ROUTINE_CONDITION.basic)).toBe(true);
    expect(isBasicRoutine("생리 기간")).toBe(true);
    expect(isFollowRoutine("따라 하기:7K3P9QXM")).toBe(true);
    expect(isBasicRoutine("따라 하기:7K3P9QXM")).toBe(false);
    expect(isFocusRoutine("따라 하기:7K3P9QXM")).toBe(false);
    // 접두사만 같은 다른 글자는 내 루틴이 아니다
    expect(isFocusRoutine(MINE_PREFIX.slice(0, -1))).toBe(false);
  });
});
