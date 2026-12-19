"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import { InfoTip } from "@/components/InfoTip/InfoTip";
import {
  routineGrass,
  weeklyAchievement,
  type GrassDay,
} from "@/lib/achievement";
import { useRoutines, useRuns } from "@/lib/data";

import card from "./card.module.css";
import styles from "./SkinHealthCard.module.css";

/** 잔디 기간 — 약 6개월. 폰에서는 가로로 넘치고 최근 주부터 보인다. */
const GRASS_WEEKS = 26;
/** 왼쪽 요일 이름 — 깃허브처럼 한 줄 걸러(월·수·금) 둬야 칸이 빽빽해 보이지 않는다. */
const WEEKDAY_LABELS = ["월", "", "수", "", "금", "", ""];

/**
 * 지난주 대비 문구. `delta` 는 %p(퍼센트포인트) 단위다 — % 와 섞어 쓰면
 * "82% 대비 5%"처럼 단위가 헷갈린다.
 *
 * `null` 은 "지난주 기록 없음"이지 "변화 없음(0)"이 아니다 — 구분해서 보여준다.
 */
function deltaInfo(delta: number | null): { icon: string; text: string } {
  if (delta === null) return { icon: "history", text: "지난주 기록 없음" };
  if (delta > 0) return { icon: "trending_up", text: `지난주보다 +${delta}%p` };
  if (delta < 0)
    return { icon: "trending_down", text: `지난주보다 ${delta}%p` };
  return { icon: "trending_flat", text: "지난주와 같음" };
}

/**
 * "이번 주 루틴 달성률" (Q10) + **루틴 잔디**(요청 16, 2026-11-18 — 깃허브 잔디처럼).
 *
 * 위는 이번 주 숫자 한 줄, 아래는 최근 26주 날짜별 칸. 칸 진하기는 주간 달성률과 같은
 * 기준이라(`routineGrass`) 두 표시가 서로 다른 말을 하지 않는다. 예전 원형 게이지는 이번 주
 * 하나만 보여 줘서 "꾸준히 하고 있다"는 감각을 주지 못했다.
 *
 * 예전엔 "피부 건강 점수"였지만 산출 근거가 없었다 — 실제 수행 기록에서
 * 계산되는 달성률로 이름과 내용을 맞췄다. 계산 자체는 순수 함수인
 * `weeklyAchievement`(src/lib/achievement.ts)가 갖고 있어 여기서는
 * 저장소만 읽어 넘기고, 표시만 담당한다.
 */
export function SkinHealthCard() {
  const routinesRes = useRoutines();
  const runsRes = useRuns();

  // 달성률은 루틴과 기록이 **둘 다** 있어야 계산된다. 하나라도 덜 왔으면 아직 모른다.
  if (!routinesRes.ready || !runsRes.ready)
    return <DataState loading label="달성률" />;

  if (routinesRes.error || runsRes.error)
    return (
      <DataState
        error
        label="달성률"
        // 둘 다 실패할 수도 있다 — 먼저 있는 쪽(routines)의 메시지를 우선한다.
        message={routinesRes.errorMessage ?? runsRes.errorMessage}
        onRetry={() => {
          routinesRes.retry();
          runsRes.retry();
        }}
      />
    );

  const { percent, delta, hasRuns } = weeklyAchievement(
    runsRes.value,
    routinesRes.value,
  );

  // 루틴이 아직 없어 예정 단계가 0 — 달성률을 계산할 수 없다.
  // CTA 는 두지 않는다 — 제품이 없으면 '루틴 만들기'가 "먼저 제품을 등록"으로 튕겼다(4라운드 m6).
  // 같은 홈의 다음 단계 카드(NextStepCard)가 제품 유무에 맞는 행동을 안내한다.
  if (percent === null) {
    return (
      <section className={`${card.card} ${styles.empty}`}>
        <Icon name="auto_awesome" filled className={styles.emptyIcon} />
        <h2 className={card.cardTitle}>루틴 잔디</h2>
        <p className={styles.emptyText}>루틴을 하면 하루 한 칸씩 자라요</p>
      </section>
    );
  }

  const { icon, text } = deltaInfo(delta);
  const grass = routineGrass(
    runsRes.value,
    routinesRes.value,
    new Date(),
    GRASS_WEEKS,
  );

  return (
    <section className={`${card.card} ${styles.section}`}>
      <div>
        <div className={styles.titleRow}>
          <h2 className={card.cardTitle}>루틴 잔디</h2>
          <InfoTip label="달성률 계산 방법">
            <p>
              이번 주에 마친 단계 ÷ 해야 할 단계예요. 아직 안 온 요일은 세지
              않아요.
            </p>
            {/* 기준 세트는 dailySet(achievement.ts): 기본 루틴 → 가장 최근 내 루틴 → 가장 최근에 담은 루틴 */}
            <p>
              기본 루틴을 하루 한 번 하는 게 기준이에요. 기본 루틴이 없으면 가장
              최근에 만든 내 루틴, 그것도 없으면 가장 최근에 담은 루틴이
              기준이에요.
            </p>
            <p>
              같은 루틴은 하루에 여러 번 해도 한 번만 세고, 다른 루틴도 더하지만
              100%를 넘지 않아요.
            </p>
            <p>잔디 한 칸은 하루예요. 그날 할 단계를 많이 마칠수록 진해요.</p>
            <p>지난주 비교는 %p(퍼센트포인트) 차이예요.</p>
          </InfoTip>
        </div>
        <p className={styles.summary}>
          {hasRuns ? (
            <>
              이번 주 달성률{" "}
              <strong className={styles.percent}>{percent}%</strong>
            </>
          ) : (
            "이번 주 기록 없음"
          )}
        </p>
        {hasRuns && (
          <p className={`${card.label} ${styles.delta}`}>
            <Icon name={icon} size="sm" />
            {text}
          </p>
        )}
      </div>

      <Grass weeks={grass} />

      {!hasRuns && (
        <Link className={styles.emptyCta} href="/routine">
          <Icon name="play_arrow" filled size="sm" />
          루틴 시작하기
        </Link>
      )}
    </section>
  );
}

const dayLabel = (day: number) => {
  const date = new Date(day);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
};

/**
 * 잔디 — 열 = 한 주(월→일), 맨 오른쪽이 이번 주. 화면 낭독기에는 칸 182개 대신
 * 요약 한 문장을 준다(칸마다 읽으면 끝이 없다). 마우스는 칸 위에서 날짜·비율을 본다(title).
 */
function Grass({ weeks }: { weeks: GrassDay[][] }) {
  const scroller = useRef<HTMLDivElement>(null);
  // 처음엔 가장 최근 주가 보이게 — 폰에서 잔디가 넘치면 왼쪽(반년 전)부터 보였다.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const days = weeks.flat().filter((day) => day.level !== null);
  const doneDays = days.filter((day) => (day.level ?? 0) > 0).length;
  const thisWeekDone = (weeks.at(-1) ?? []).filter(
    (day) => (day.level ?? 0) > 0,
  ).length;

  return (
    <div className={styles.grassWrap}>
      <div
        ref={scroller}
        className={styles.scroller}
        role="img"
        aria-label={`최근 ${weeks.length}주 루틴 기록: 루틴을 한 날 ${doneDays}일, 이번 주 ${thisWeekDone}일`}
      >
        <div className={styles.grass}>
          <div className={styles.weekdays}>
            <span className={styles.month} />
            {WEEKDAY_LABELS.map((label, index) => (
              <span key={index} className={styles.weekday}>
                {label}
              </span>
            ))}
          </div>
          {weeks.map((week, index) => {
            const monday = new Date(week[0].day);
            const previous =
              index > 0 ? new Date(weeks[index - 1][0].day) : null;
            // 달이 바뀌는 첫 주에만 달 이름 — 깃허브와 같은 방식
            const showMonth =
              previous === null || previous.getMonth() !== monday.getMonth();
            return (
              <div key={week[0].day} className={styles.week}>
                <span className={styles.month}>
                  {showMonth && index < weeks.length - 1
                    ? `${monday.getMonth() + 1}월`
                    : ""}
                </span>
                {week.map((day) =>
                  day.level === null ? (
                    <span key={day.day} className={styles.future} />
                  ) : (
                    <span
                      key={day.day}
                      className={`${styles.cell} ${styles[`l${day.level}`]} ${
                        day.isToday ? styles.today : ""
                      }`}
                      title={`${dayLabel(day.day)} · ${day.percent}%`}
                    />
                  ),
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.legend} aria-hidden="true">
        적게
        {[0, 1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className={`${styles.cell} ${styles[`l${level}`]}`}
          />
        ))}
        많이
      </div>
    </div>
  );
}
