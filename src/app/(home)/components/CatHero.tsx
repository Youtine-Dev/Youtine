"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSyncExternalStore } from "react";

import { totalMinutes } from "@/app/routine/routineTime";
import { Icon } from "@/components/Icon";
import { NAME_KEY } from "@/components/TopAppBar/TopAppBar";
import { usePoints, useProducts, useRoutines, useRuns } from "@/lib/data";
import { daysToNextBonus } from "@/lib/points/rules";
import {
  isSameLocalDay,
  RUN_START_KEY,
  type RunStart,
} from "@/lib/storage/history";
import { useStored } from "@/lib/storage/useStored";

import { dirtLevel, lastWashedAt } from "../hooks/catMood";
import { catVoice, type CatCta } from "../hooks/catVoice";
import styles from "./CatHero.module.css";
import { pickSuggestion } from "./NextStepCard";
import { YoutineCat } from "./YoutineCat";

const NO_RUN_START: RunStart | null = null;

/* 분 단위 지금 시각(기기). 서버 스냅샷은 null 이라 첫 렌더는 말을 아낀다(YoutineCat 과 같은 이유). */
const MINUTE_MS = 60_000;
const subscribeMinute = (onChange: () => void) => {
  const id = window.setInterval(onChange, 30_000);
  return () => window.clearInterval(id);
};
const getMinute = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
const getServerMinute = () => null;

const won = new Intl.NumberFormat("ko-KR");

const CTA_LABEL: Record<Exclude<CatCta, "start">, string> = {
  scan: "화장품 등록하기",
  create: "내 루틴 만들기",
  browse: "다른 사람 루틴 둘러보기",
};

const CTA_HREF: Record<Exclude<CatCta, "start">, Route> = {
  scan: "/scan",
  create: "/routine/new",
  browse: "/discover",
};

/**
 * 홈의 주인공: 고양이 유틴 + 유틴의 한마디 + 연속 일수·포인트 + 주요 행동 하나(계획서 D5).
 * 한마디는 상태(꼬질함, 오늘 한 루틴, 연속 일수, 시간대)로 고른다(catVoice, 순수 함수).
 * 화면의 눈에 띄는 버튼은 여기 하나다(buttons.md: 한 화면에 1~2개).
 */
export function CatHero() {
  const routinesRes = useRoutines();
  const runsRes = useRuns();
  const productsRes = useProducts();
  const points = usePoints();
  const userName = useStored<string>(NAME_KEY, "");
  const { value: runStart } = useStored<RunStart | null>(
    RUN_START_KEY,
    NO_RUN_START,
  );
  const now = useSyncExternalStore(subscribeMinute, getMinute, getServerMinute);

  // 포인트(연속 일수)도 기다린다. 안 기다리면 한마디가 연속 0일 기준으로 먼저 떴다가 바뀐다.
  // 실패해도 error 로 ready 가 되므로 막히지 않는다.
  const ready =
    now !== null &&
    routinesRes.ready &&
    runsRes.ready &&
    productsRes.ready &&
    points.ready &&
    userName.ready;
  const unknown = routinesRes.error || runsRes.error || productsRes.error;

  const routines = routinesRes.value;
  const runs = runsRes.value;
  const date = new Date(now ?? 0);
  const suggestion = ready
    ? pickSuggestion(routines, runs, runStart, date)
    : null;
  const nextRoutine =
    suggestion &&
    (suggestion.kind === "in-progress" || suggestion.kind === "suggested")
      ? suggestion.routine
      : null;
  const resumeStep = suggestion?.kind === "in-progress" ? suggestion.step : 1;
  // 포인트를 못 받았으면 잔액도 연속 일수도 모른다. 칩은 "-"로 두고("연속 0일"이라 단정하지 않는다),
  // 한마디에는 0 을 넘긴다. catVoice 는 0 이면 연속·보너스 문장을 고르지 않는다.
  const pointsKnown = points.ready && !points.error;
  const streak = pointsKnown ? points.value.streak : 0;

  const voice = ready
    ? catVoice({
        userName: userName.value,
        level: dirtLevel(lastWashedAt(runs), now ?? 0),
        hour: date.getHours(),
        unknown,
        productCount: productsRes.value.length,
        routineCount: routines.length,
        next: nextRoutine
          ? {
              time: nextRoutine.time,
              minutes: totalMinutes(nextRoutine.steps),
            }
          : null,
        streak,
        doneToday: runs.some((run) => isSameLocalDay(run.finishedAt, date)),
        daysToBonus: daysToNextBonus(streak),
      })
    : null;

  return (
    <YoutineCat>
      {/* 한마디: 고양이를 가리지 않게 그림 밖, 이름 아래에 늘 보인다(말풍선 꼬리는 위쪽 고양이를 향한다).
          늘 보이는 본문이라 live 영역으로 두지 않는다. 데이터 재요청이나 이름 입력으로 바뀔 때마다 다시 읽힐 수 있다.
          터치해서 뜨는 말풍선은 YoutineCat 의 srOnly live 영역이 읽어 준다. */}
      <p className={styles.voice}>{voice ? voice.line : " "}</p>

      <ul className={styles.chips} aria-label="나의 기록">
        <li className={`${styles.chip} ${styles.streak}`}>
          <Icon name="local_fire_department" filled size="sm" />
          <span>
            연속 <strong>{pointsKnown ? streak : "-"}</strong>일
          </span>
        </li>
        <li>
          <Link
            href="/store/points"
            className={`${styles.chip} ${styles.points}`}
          >
            <Icon name="toll" filled size="sm" />
            <span>
              <strong>
                {pointsKnown ? won.format(points.value.balance) : "-"}
              </strong>
              P
            </span>
          </Link>
        </li>
      </ul>

      {voice &&
        (voice.cta === "start" && nextRoutine ? (
          <Link
            href={`/routine/${nextRoutine.id}/${resumeStep}` as Route}
            className={styles.cta}
          >
            <Icon name="play_arrow" filled />
            <span className={styles.ctaLabel}>
              {suggestion?.kind === "in-progress"
                ? `이어서 하기 · ${nextRoutine.name}`
                : `같이 씻자 · ${nextRoutine.time === "am" ? "아침" : "저녁"} 루틴`}
            </span>
          </Link>
        ) : voice.cta !== "start" ? (
          <Link href={CTA_HREF[voice.cta]} className={styles.cta}>
            <Icon
              name={
                voice.cta === "scan"
                  ? "add"
                  : voice.cta === "create"
                    ? "auto_awesome"
                    : "explore"
              }
              filled
            />
            <span className={styles.ctaLabel}>{CTA_LABEL[voice.cta]}</span>
          </Link>
        ) : null)}
    </YoutineCat>
  );
}
