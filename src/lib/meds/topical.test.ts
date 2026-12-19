import { describe, expect, it } from "vitest";

import { isTopical } from "./topical";

describe("isTopical", () => {
  it("바르는 제형은 받는다", () => {
    for (const name of [
      "후시딘연고",
      "마데카솔케어연고",
      "디페린겔0.1%",
      "로게인폼5%",
      "포비돈요오드액",
    ])
      expect(isTopical(name, "")).toBe(true);
  });

  // P4 검토 확정 — 같은 정규식으로 재현됐던 것들
  it("먹는 약·수액·목에 뿌리는 약은 뺀다", () => {
    for (const name of [
      "까스활명수큐액",
      "겔포스엠현탁액",
      "타이레놀현탁액",
      "하트만액",
      "베타딘인후스프레이",
      "타이레놀정500밀리그람",
    ])
      expect(isTopical(name, "")).toBe(false);
  });

  it("이름에 제형이 없어도 분류가 외피용이면 받는다", () => {
    expect(isTopical("어떤약", "외피용약")).toBe(true);
    expect(isTopical("어떤약", "")).toBe(false);
  });
});
