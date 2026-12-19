/**
 * 고양이 유틴의 한마디(순수 함수). 홈 첫 화면의 주인공 문장이다(계획서 D5).
 *
 * 캐릭터: 깔끔쟁이 고양이. **내가 씻어야 유틴도 씻는다**(루틴을 안 하면 4시간마다 꼬질해지는 그림과 이어진다).
 * 말투: 반말, 짧게, 조르기 → 삐짐 → 칭찬. 듀오링고 부엉이처럼 귀엽게 재촉하되 죄책감을 주지 않는다
 * (꾸중 대신 "같이 하자"). 한 문장에 할 일 하나.
 *
 * 우선순위: 기록을 모름 > 화장대가 빔 > 루틴이 없음 > 오늘 다 함 > 연속 기록이 끊길 위기 > 꼬질함 단계 > 시간대.
 */

import { isNight } from "./catMood";

export type CatCta = "scan" | "create" | "start" | "browse";

export type CatVoiceInput = {
  /** 설정에 적은 사용자 이름(없으면 빈 문자열) */
  userName: string;
  /** 꼬질함 0~4 */
  level: number;
  hour: number;
  /** 기록·루틴을 아직 모르거나 못 불러왔다 */
  unknown: boolean;
  productCount: number;
  routineCount: number;
  /** 지금 권할 루틴(오늘 아직 안 한 것). 없으면 오늘 다 했다. */
  next: { time: "am" | "pm"; minutes: number | null } | null;
  /** 연속 일수(오늘 아직 안 했으면 어제까지) */
  streak: number;
  /** 오늘 한 루틴이 있나 */
  doneToday: boolean;
  /** 다음 연속 보너스까지 남은 날 */
  daysToBonus: number;
};

export type CatVoice = {
  line: string;
  /** 말풍선 아래 주요 행동(화면에 하나만, buttons.md: 화면당 눈에 띄는 버튼 1~2개) */
  cta: CatCta;
};

/** 받침 있는 이름은 "아", 없는 이름은 "야"(태엽아, 유진아, 가현아, 승원아 / 하나야). 한글이 아니면 쉼표. */
export function callName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  const last = trimmed.charCodeAt(trimmed.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return `${trimmed}, `;
  return (last - 0xac00) % 28 === 0 ? `${trimmed}야, ` : `${trimmed}아, `;
}

function routineMinutes(minutes: number | null): string {
  return minutes && minutes > 0 ? `${minutes}분` : "잠깐";
}

export function catVoice(input: CatVoiceInput): CatVoice {
  const call = callName(input.userName);

  if (input.unknown) return { line: "안녕! 오늘 피부는 어때?", cta: "start" };

  if (input.productCount === 0)
    return {
      line: `${call}화장대가 텅 비었어. 쓰는 화장품부터 보여 줘!`,
      cta: "scan",
    };

  if (input.routineCount === 0)
    return {
      line: `${call}화장품은 봤어. 이걸로 내가 루틴 짜 줄게!`,
      cta: "create",
    };

  if (!input.next) {
    if (input.streak >= 2)
      return {
        line: `오늘 루틴 끝! 연속 ${input.streak}일째야. 나 반짝반짝해`,
        cta: "browse",
      };
    return {
      line: "오늘 루틴 끝! 덕분에 나도 뽀송해졌어",
      cta: "browse",
    };
  }

  const time = routineMinutes(input.next.minutes);
  const slot = input.next.time === "am" ? "아침" : "저녁";

  // 연속 기록이 오늘 끊길 수 있다(저녁인데 아직 안 했다). 듀오링고식 위기감, 대신 귀엽게.
  if (!input.doneToday && input.streak >= 2 && input.hour >= 18)
    return {
      line: `${call}연속 ${input.streak}일이 오늘 끊기면 나 울 거야… ${time}만 같이 하자`,
      cta: "start",
    };

  if (isNight(input.hour) && input.next.time === "pm")
    return {
      line: "자기 전에 저녁 루틴! 그래야 나도 꿀잠 자",
      cta: "start",
    };

  if (input.level >= 4)
    return {
      line: `…나 삐졌어. 아무도 안 씻겨 줘. 지금 ${slot} 루틴 하면 용서해 줄게`,
      cta: "start",
    };
  if (input.level === 3)
    return {
      line: `${call}나 이러다 먼지 고양이 돼. 지금 씻자!`,
      cta: "start",
    };
  if (input.level === 2)
    return {
      line: `나 꼬질꼬질해지는 중이야… ${time}만 내 줘`,
      cta: "start",
    };

  if (input.daysToBonus <= 2 && input.streak > 0)
    return {
      line: `${input.daysToBonus}일만 더 하면 200P 보너스야! ${slot} 루틴 가자`,
      cta: "start",
    };

  if (input.next.time === "am")
    return {
      line: `${call}아침 루틴 ${time}이면 돼. 같이 하자!`,
      cta: "start",
    };
  // 아침에 이미 했고 아직 낮이면 저녁을 재촉하지 않는다(아침 9시에 "저녁 할 시간"은 틀린 말).
  if (input.doneToday && input.hour < 17)
    return { line: `${call}아침 루틴 끝! 저녁에 또 같이 씻자`, cta: "start" };
  // 방금 씻은(깨끗한) 유틴도 이 줄을 말할 수 있어 "씻고 싶어"는 쓰지 않는다.
  return { line: `${call}저녁 루틴 할 시간이야. 같이 씻자!`, cta: "start" };
}
