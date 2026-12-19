"use client";

import Image, { type StaticImageData } from "next/image";
import {
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { Icon } from "@/components/Icon";
import { useRuns } from "@/lib/data";
import { save } from "@/lib/storage/local";
import { useStored } from "@/lib/storage/useStored";

import {
  ANGRY_TAPS,
  catLine,
  dirtLevel,
  lastWashedAt,
  recentTaps,
} from "../hooks/catMood";
import card from "./card.module.css";
import styles from "./YoutineCat.module.css";
import angryShake from "./youtine-cat/angry-shake.webp";
import angry from "./youtine-cat/angry.webp";
import clean from "./youtine-cat/clean.webp";
import dirty1 from "./youtine-cat/dirty1.webp";
import dirty2 from "./youtine-cat/dirty2.webp";
import dirty3 from "./youtine-cat/dirty3.webp";
import dirty4 from "./youtine-cat/dirty4.webp";

/**
 * 홈 캐릭터 '유틴' — 루틴을 안 할수록 4시간마다 더러워지고, 연달아 쓰다듬으면 화낸다
 * (사용자 요청 2026-11-11). 고양이는 그루밍을 많이 해서 이 앱과 어울린다.
 *
 * 지금 그림은 상태별 통짜 7장이라 **몸 전체**만 움직일 수 있다(둥실·숨쉬기·흔들림·눌림).
 * 눈 깜빡임·귀 쫑긋처럼 부위가 따로 움직이려면 레이어로 나뉜 그림이 필요하다 —
 * `docs/plans/2026-11-11-youtine-cat/README.md` 의 그림 요청 목록 참조.
 */

const DIRT_FRAMES = [clean, dirty1, dirty2, dirty3, dirty4];
const ALL_FRAMES: StaticImageData[] = [...DIRT_FRAMES, angry, angryShake];

const DIRT_LINES = [
  "깨끗해요! 기분 최고예요",
  "슬슬 세수하고 싶어요",
  "꼬질꼬질해지고 있어요…",
  "많이 더러워요. 씻겨 주세요!",
  "으앙… 너무 더러워요",
];

/** 화난 상태가 이어지는 시간. 화난 동안 또 누르면 처음부터 다시 센다. */
const ANGRY_MS = 3_000;
/** 화내기 시작할 때 잠깐 흔들린 잔상 그림을 보여 준다. */
const SHAKE_FLASH_MS = 320;
/**
 * 말풍선은 터치했을 때만 잠깐 뜬다(사용자 요청 2026-11-18 — 늘 떠 있으면 고양이를 가린다).
 * 화남(3초)보다 조금 짧게 둬서, 사라지는 0.3초 동안 문구가 평소 대사로 바뀌어 비치지 않게 한다.
 */
const TALK_MS = 2_600;
const ANGRY_LINE = "그만 만져요! 화났어요";

/*
 * 지금 시각(분 단위) — 기기에서만 센다. 서버 스냅샷은 null 이라 첫 렌더는 고양이를 숨겼다가
 * 하이드레이션 뒤 맞는 단계로 나타난다(서버가 '깨끗'으로 그렸다가 '엉망'으로 바뀌는 깜빡임 방지).
 * 분이 바뀔 때만 새 값이라 4시간 경계를 넘으면 그 자리에서 단계가 바뀐다.
 */
const MINUTE_MS = 60_000;
const subscribeMinute = (onChange: () => void) => {
  const id = window.setInterval(onChange, 15_000);
  return () => window.clearInterval(id);
};
const getMinute = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
const getServerMinute = () => null;

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 고양이 이름 — 사용자가 바꿀 수 있다(사용자 요청 2026-11-18). 사용자 이름(`user-name`)처럼
 * 기기별 localStorage 에 둔다. 비우면 기본 이름으로 돌아간다.
 */
const CAT_NAME_KEY = "cat-name";
const DEFAULT_CAT_NAME = "유틴";
const MAX_CAT_NAME = 10;

/** 하트가 떠오르는 자리 — 겹치지 않게 돌려 쓴다(위치는 CSS 의 data-slot). */
const HEART_SLOTS = 5;

type Heart = { id: number; slot: number };

/**
 * @param children 이름 아래에 붙는 내용(홈: 유틴의 한마디·연속 일수·포인트·같이 씻자 버튼, CatHero).
 */
export function YoutineCat({ children }: { children?: ReactNode }) {
  const runsRes = useRuns();
  const storedName = useStored<string>(CAT_NAME_KEY, "");
  const name = storedName.value.trim() || DEFAULT_CAT_NAME;
  const now = useSyncExternalStore(subscribeMinute, getMinute, getServerMinute);

  const washedAt = lastWashedAt(runsRes.value);
  const level = now === null ? 0 : dirtLevel(washedAt, now);
  // 기록을 받기 전엔 단계를 모른다 — 실패해도 고양이는 보여 준다(깨끗한 상태, 부가 정보라서).
  const known = now !== null && runsRes.ready;
  /** 기록을 못 불러왔다 — 그림은 깨끗하게 두되 "기분 최고"·"기록 없음"처럼 사실인 척하지 않는다. */
  const unknownRuns = known && runsRes.error;

  const [isAngry, setAngry] = useState(false);
  const [flash, setFlash] = useState(false);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const taps = useRef<number[]>([]);
  const angryTimer = useRef<number | undefined>(undefined);
  const flashTimer = useRef<number | undefined>(undefined);
  const [talking, setTalking] = useState(false);
  /** 밤 멘트를 터치마다 돌려 쓰는 순번. */
  const [tapCount, setTapCount] = useState(0);
  const talkTimer = useRef<number | undefined>(undefined);
  const heartId = useRef(0);
  const body = useRef<HTMLSpanElement>(null);

  useEffect(
    () => () => {
      window.clearTimeout(angryTimer.current);
      window.clearTimeout(flashTimer.current);
      window.clearTimeout(talkTimer.current);
    },
    [],
  );

  function handleTap() {
    const at = Date.now();
    taps.current = recentTaps(taps.current, at);

    // 누를 때마다 말풍선을 다시 띄우고 사라지는 시각을 미룬다.
    setTapCount((count) => count + 1);
    setTalking(true);
    window.clearTimeout(talkTimer.current);
    talkTimer.current = window.setTimeout(() => setTalking(false), TALK_MS);

    if (!prefersReducedMotion()) {
      // 눌리는 맛 — 납작해졌다 튀어 오른다. 연타하면 앞 애니메이션을 덮어 이어 간다.
      body.current?.animate(
        [
          { transform: "scale(1, 1)" },
          { transform: "scale(1.1, 0.86)" },
          { transform: "scale(0.95, 1.07)" },
          { transform: "scale(1.02, 0.98)" },
          { transform: "scale(1, 1)" },
        ],
        { duration: 460, easing: "ease-out" },
      );
    }

    if (isAngry || taps.current.length >= ANGRY_TAPS) {
      if (!isAngry) {
        setFlash(true);
        window.clearTimeout(flashTimer.current);
        flashTimer.current = window.setTimeout(
          () => setFlash(false),
          SHAKE_FLASH_MS,
        );
      }
      setAngry(true);
      window.clearTimeout(angryTimer.current);
      angryTimer.current = window.setTimeout(() => {
        setAngry(false);
        taps.current = [];
      }, ANGRY_MS);
      return;
    }

    // 화나기 전엔 하트가 하나씩 떠오른다.
    heartId.current += 1;
    const id = heartId.current;
    setHearts((list) => [
      ...list.slice(-(HEART_SLOTS - 1)),
      { id, slot: id % HEART_SLOTS },
    ]);
  }

  /*
   * 단계를 알기 전엔 어떤 그림도 켜지 않는다 — '깨끗'을 켜 두면 고양이가 나타나는 0.5초 동안
   * 더러운 사용자에게 깨끗한 잔상이 최대 20% 비쳤다(실측). 알게 되면 맞는 그림으로 바로 나타난다.
   */
  const frame = !known
    ? null
    : isAngry
      ? flash
        ? angryShake
        : angry
      : DIRT_FRAMES[level];
  // 단계를 알기 전엔 말하지 않는다 — "깨끗해요"를 먼저 말하고 바꾸면 틀린 말이 된다.
  const line =
    !known || now === null
      ? ""
      : catLine({
          level,
          // 기기 시각 — 밤(22–6시)이면 잘 시간 멘트. now 는 분 단위라 시가 바뀌면 다시 그린다.
          hour: new Date(now).getHours(),
          tapIndex: tapCount,
          angry: isAngry,
          unknownRuns,
          dirtLines: DIRT_LINES,
          angryLine: ANGRY_LINE,
        });
  const hoursAgo =
    known && washedAt !== null && now !== null
      ? Math.floor((now - washedAt) / 3_600_000)
      : null;

  return (
    <section className={`${card.card} ${styles.card}`}>
      {/* 고양이 + 터치하면 머리 위에 뜨는 말풍선(사용자 요청 2026-11-18). 말풍선은 터치를 통과시킨다. */}
      <div className={styles.stage}>
        <button
          type="button"
          className={`${styles.cat} ${known ? styles.shown : ""}`}
          onClick={handleTap}
          aria-label={`${name} 쓰다듬기`}
          // 더러울수록 느리고 낮게 뜬다(기운 없는 고양이) — 단계별 값은 CSS 가 data-level 로 정한다.
          data-level={level}
        >
          <span className={styles.float}>
            <span className={styles.sway}>
              <span className={styles.breathe}>
                <span
                  ref={body}
                  className={`${styles.body} ${isAngry ? styles.shake : ""}`}
                >
                  {ALL_FRAMES.map((src) => (
                    <Image
                      key={src.src}
                      src={src}
                      alt=""
                      // 미리 전부 받아 둔다 — 단계가 바뀔 때 로딩 깜빡임 없이 투명도만 넘긴다.
                      // priority 는 Next 16 에서 deprecated 이고, 안 보이는 6장까지 고우선 preload 가 된다.
                      loading="eager"
                      unoptimized
                      className={`${styles.frame} ${src === frame ? styles.active : ""}`}
                    />
                  ))}
                </span>
              </span>
            </span>
          </span>
          {hearts.map((heart) => (
            <span
              key={heart.id}
              className={styles.heart}
              data-slot={heart.slot}
              onAnimationEnd={() =>
                setHearts((list) => list.filter((item) => item.id !== heart.id))
              }
              aria-hidden="true"
            >
              <Icon name="favorite" filled />
            </span>
          ))}
        </button>

        {/* 보이는 말풍선 — 사라지는 동안에도 문구가 남아 있어야 해서 늘 그려 두고 투명도만 바꾼다. */}
        <p
          className={`${styles.bubble} ${known && talking ? styles.bubbleShown : ""}`}
          aria-hidden="true"
        >
          {line}
        </p>
        {/* 읽어 주는 쪽 — 터치해 말풍선이 뜰 때만 내용이 생겨 그때 읽힌다(하트는 장식이라 안 읽는다).
            live 영역은 처음부터 있어야 바뀐 내용을 읽으므로 비워 둘 뿐 지우지 않는다. */}
        <p className={styles.srOnly} aria-live="polite">
          {known && talking ? line : ""}
        </p>
      </div>

      <div className={styles.side}>
        <div className={styles.text}>
          {/* 저장된 이름을 읽기 전(서버 렌더)엔 자리만 잡는다. 기본 이름이 보였다 바뀌지 않게. */}
          {storedName.ready ? (
            <CatName name={name} />
          ) : (
            <span className={styles.namePlaceholder} />
          )}
          {known && !unknownRuns && (
            <p className={styles.sub}>
              {/* 이름 뒤 조사(이/가)가 이름마다 달라 이름을 문장에 넣지 않는다. */}
              {hoursAgo === null
                ? "루틴을 마치면 깨끗해져요"
                : hoursAgo < 1
                  ? "방금 루틴 완료"
                  : hoursAgo < 24
                    ? `마지막 루틴 ${hoursAgo}시간 전`
                    : // 며칠 쉰 사용자에게 "398시간 전"은 읽히지 않는다.
                      `마지막 루틴 ${Math.floor(hoursAgo / 24)}일 전`}
            </p>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}

/**
 * 이름 — 누르면 그 자리에서 입력칸이 된다. Enter·바깥 누르기 = 저장, Esc = 취소.
 * 키보드로 끝내면 이름 버튼으로 포커스를 돌려준다(바깥을 눌렀으면 그쪽을 빼앗지 않는다).
 */
function CatName({ name }: { name: string }) {
  /** null 이면 보기 상태. */
  const [draft, setDraft] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  /*
   * 한 번 끝낸 편집은 다시 처리하지 않는다 — Esc 로 취소해 입력칸이 사라질 때 들어오는 blur 가
   * 저장으로 처리되면 취소한 이름이 저장된다.
   */
  const finished = useRef(false);

  function finish(commit: boolean, refocus: boolean) {
    if (finished.current || draft === null) return;
    finished.current = true;
    if (commit) save(CAT_NAME_KEY, draft.trim().slice(0, MAX_CAT_NAME));
    setDraft(null);
    if (refocus) requestAnimationFrame(() => button.current?.focus());
  }

  if (draft !== null) {
    return (
      <input
        className={styles.nameInput}
        value={draft}
        maxLength={MAX_CAT_NAME}
        // 이름 버튼을 누른 직후라 사용자가 기대하는 곳이다.
        autoFocus
        enterKeyHint="done"
        aria-label="고양이 이름"
        placeholder={DEFAULT_CAT_NAME}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => finish(true, false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            finish(true, true);
          } else if (event.key === "Escape") {
            finish(false, true);
          }
        }}
      />
    );
  }

  return (
    <button
      ref={button}
      type="button"
      className={styles.name}
      onClick={() => {
        finished.current = false;
        setDraft(name);
      }}
      aria-label={`고양이 이름 ${name}, 바꾸기`}
    >
      {name}
    </button>
  );
}
