import { describe, expect, it } from "vitest";

import { toSkinProfile } from "./rows";

const base = {
  wonder: "모공이 넓어요",
  usable_morning: "5분",
  usable_evening: "10분",
  updated_at: "2026-11-18T03:00:00.000Z",
};

describe("toSkinProfile", () => {
  // 009 컬럼을 빠뜨려 내 고민 탭이 `skinConcerns.join` 에서 터졌다(2026-11-18).
  it("피부 타입·고민을 옮기고, 고민은 목록 순서로 맞춘다", () => {
    const profile = toSkinProfile({
      ...base,
      skin_type: "지성",
      concerns: '["모공","여드름"]',
    });
    expect(profile?.skinType).toBe("지성");
    expect(profile?.skinConcerns).toEqual(["여드름", "모공"]);
  });

  it("옛 행(009 전, NULL)은 미입력이다 — skinConcerns 가 undefined 가 아니다", () => {
    const profile = toSkinProfile({ ...base, skin_type: null, concerns: null });
    expect(profile?.skinType).toBeNull();
    expect(profile?.skinConcerns).toEqual([]);
  });

  it("목록 밖 값은 버린다", () => {
    const profile = toSkinProfile({
      ...base,
      skin_type: "수부지",
      concerns: '["여드름","탈모"]',
    });
    expect(profile?.skinType).toBeNull();
    expect(profile?.skinConcerns).toEqual(["여드름"]);
  });

  it("고민 문장이 비어도(피부 타입만 저장) 프로필이다", () => {
    const profile = toSkinProfile({ ...base, wonder: "", skin_type: "건성" });
    expect(profile?.wonder).toBe("");
    expect(profile?.skinType).toBe("건성");
  });
});
