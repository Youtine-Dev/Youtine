import { describe, expect, it } from "vitest";

import {
  FOLLOW_PREFIX,
  followCode,
  formatShareCode,
  newShareCode,
  normalizeShareCode,
} from "./code";

describe("newShareCode", () => {
  it("Crockford 문자 8자: 헷갈리는 I·L·O·U 가 없다", () => {
    for (let i = 0; i < 200; i++) {
      expect(newShareCode()).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
    }
  });

  it("매번 다르다", () => {
    const codes = new Set(Array.from({ length: 200 }, newShareCode));
    expect(codes.size).toBe(200);
  });
});

describe("normalizeShareCode", () => {
  it("소문자·공백·하이픈을 받아 주고 O→0, I·L→1", () => {
    expect(normalizeShareCode("7k3p-9qxm")).toBe("7K3P9QXM");
    expect(normalizeShareCode(" 7K3P 9QXM ")).toBe("7K3P9QXM");
    expect(normalizeShareCode("OIL0ABCD")).toBe("0110ABCD");
  });

  it("길이·문자가 틀리면 null", () => {
    expect(normalizeShareCode("7K3P9QX")).toBeNull();
    expect(normalizeShareCode("7K3P9QXMM")).toBeNull();
    expect(normalizeShareCode("7K3P9QXU")).toBeNull();
    expect(normalizeShareCode("가나다라마바사아")).toBeNull();
  });

  it("만든 코드는 그대로 통과한다", () => {
    const code = newShareCode();
    expect(normalizeShareCode(formatShareCode(code))).toBe(code);
  });
});

describe("followCode", () => {
  it("받은 루틴 저장 단위에서 코드를 꺼낸다", () => {
    expect(followCode(`${FOLLOW_PREFIX}7K3P9QXM`)).toBe("7K3P9QXM");
    expect(followCode("평소")).toBeNull();
    expect(followCode("고민 집중")).toBeNull();
    expect(followCode(`${FOLLOW_PREFIX}망가진값`)).toBeNull();
  });
});
