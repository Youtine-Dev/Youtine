import { describe, expect, it } from "vitest";

import { callName, catVoice, type CatVoiceInput } from "./catVoice";

const base: CatVoiceInput = {
  userName: "",
  level: 0,
  hour: 9,
  unknown: false,
  productCount: 5,
  routineCount: 2,
  next: { time: "am", minutes: 3 },
  streak: 0,
  doneToday: false,
  daysToBonus: 7,
};

describe("callName", () => {
  it("받침이 있으면 아, 없으면 야", () => {
    expect(callName("태엽")).toBe("태엽아, ");
    expect(callName("유진")).toBe("유진아, ");
    expect(callName("하나")).toBe("하나야, ");
    expect(callName(" 가현 ")).toBe("가현아, ");
  });

  it("이름이 없으면 부르지 않고, 한글이 아니면 쉼표만", () => {
    expect(callName("")).toBe("");
    expect(callName("Amy")).toBe("Amy, ");
  });
});

describe("catVoice", () => {
  it("처음 온 사람: 화장대가 비었으면 제품 등록부터", () => {
    expect(catVoice({ ...base, productCount: 0 }).cta).toBe("scan");
  });

  it("제품은 있는데 루틴이 없으면 루틴 만들기", () => {
    expect(catVoice({ ...base, routineCount: 0 }).cta).toBe("create");
  });

  it("오늘 다 했으면 칭찬하고 둘러보기로(재촉하지 않는다)", () => {
    const voice = catVoice({ ...base, next: null, doneToday: true, streak: 4 });
    expect(voice.cta).toBe("browse");
    expect(voice.line).toContain("4일째");
  });

  it("저녁인데 연속 기록이 끊길 위기면 그 말이 먼저다", () => {
    const voice = catVoice({
      ...base,
      hour: 20,
      streak: 5,
      next: { time: "pm", minutes: 4 },
      userName: "태엽",
    });
    expect(voice.line).toContain("연속 5일");
    expect(voice.line.startsWith("태엽아, ")).toBe(true);
    expect(voice.cta).toBe("start");
  });

  it("꼬질함 단계가 높을수록 더 조른다(4단계는 삐짐)", () => {
    expect(catVoice({ ...base, level: 2 }).line).toContain("꼬질");
    expect(catVoice({ ...base, level: 3 }).line).toContain("먼지 고양이");
    expect(catVoice({ ...base, level: 4 }).line).toContain("삐졌어");
  });

  it("보너스가 가까우면 포인트로 꼬신다", () => {
    expect(catVoice({ ...base, streak: 5, daysToBonus: 2 }).line).toContain(
      "200P",
    );
  });

  it("아침을 마친 낮에는 저녁을 재촉하지 않고, 저녁이 되면 부른다", () => {
    const pm = { time: "pm" as const, minutes: 4 };
    expect(
      catVoice({ ...base, hour: 9, doneToday: true, streak: 1, next: pm }).line,
    ).toContain("아침 루틴 끝");
    expect(
      catVoice({ ...base, hour: 19, doneToday: true, streak: 1, next: pm })
        .line,
    ).toContain("저녁 루틴 할 시간");
  });

  it("연속 일수를 모르면(0) 연속·보너스를 말하지 않는다(포인트 실패 때 CatHero 가 0 을 넘긴다)", () => {
    const lines = [
      catVoice({ ...base, streak: 0, next: null, doneToday: true }),
      catVoice({
        ...base,
        streak: 0,
        hour: 20,
        next: { time: "pm", minutes: 4 },
      }),
      catVoice({ ...base, streak: 0, daysToBonus: 1 }),
    ].map((voice) => voice.line);
    for (const line of lines) {
      expect(line).not.toContain("연속");
      expect(line).not.toContain("200P");
    }
  });

  it("기록을 모르면 사실인 척 재촉하지 않는다", () => {
    expect(catVoice({ ...base, unknown: true, level: 4 }).line).toBe(
      "안녕! 오늘 피부는 어때?",
    );
  });
});
