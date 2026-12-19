"use client";

import type { Route } from "next";
import Link from "next/link";

import { TIME_ICON, TIME_LABEL, totalMinutes } from "@/app/routine/routineTime";
import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import { dailySet } from "@/lib/achievement";
import { useRoutines, useRuns } from "@/lib/data";
import { isSameLocalDay } from "@/lib/storage/history";

import card from "./card.module.css";
import styles from "./TodayRoutines.module.css";

/**
 * 오늘 할 루틴: 매일 하는 세트(dailySet)를 아침·저녁 순서로, 했는지와 함께 보인다.
 * 시작 버튼은 고양이 카드에 하나만 있다(이 목록의 줄은 플레이리스트로 가는 링크).
 * 그룹 목록 모양(lists-and-tables.md): 왼쪽 아이콘, 제목·보조 글, 오른쪽 상태와 꺾쇠.
 */
export function TodayRoutines() {
  const routinesRes = useRoutines();
  const runsRes = useRuns();

  if (!routinesRes.ready || !runsRes.ready)
    return <DataState loading label="오늘 루틴" />;
  if (routinesRes.error)
    return (
      <DataState
        error
        label="오늘 루틴"
        message={routinesRes.errorMessage}
        onRetry={routinesRes.retry}
      />
    );

  const today = new Date();
  const list = [...dailySet(routinesRes.value)].sort((a, b) =>
    a.time === b.time ? 0 : a.time === "am" ? -1 : 1,
  );
  if (list.length === 0) return null;
  const done = new Set(
    (runsRes.error ? [] : runsRes.value)
      .filter((run) => isSameLocalDay(run.finishedAt, today))
      .map((run) => run.routineId),
  );
  const doneCount = list.filter((routine) => done.has(routine.id)).length;

  return (
    <section
      className={`${card.card} ${styles.card}`}
      aria-labelledby="today-title"
    >
      <div className={styles.head}>
        <h2 id="today-title" className={card.cardTitle}>
          오늘 루틴
        </h2>
        <span className={styles.count}>
          {doneCount}/{list.length} 완료
        </span>
      </div>
      <ul className={styles.list}>
        {list.map((routine) => {
          const minutes = totalMinutes(routine.steps);
          const isDone = done.has(routine.id);
          return (
            <li key={routine.id}>
              <Link
                href={`/routine/${routine.id}` as Route}
                className={styles.row}
              >
                <span
                  className={`${styles.icon} ${routine.time === "am" ? styles.am : styles.pm}`}
                  aria-hidden="true"
                >
                  <Icon name={TIME_ICON[routine.time]} filled size="sm" />
                </span>
                <span className={styles.text}>
                  <span className={styles.title}>{routine.name}</span>
                  <span className={styles.sub}>
                    {TIME_LABEL[routine.time]} · {routine.steps.length}단계
                    {minutes !== null && ` · ${minutes}분`}
                  </span>
                </span>
                <span
                  className={`${styles.status} ${isDone ? styles.done : ""}`}
                >
                  {isDone ? (
                    <>
                      <Icon name="check_circle" filled size="sm" />
                      완료
                    </>
                  ) : (
                    "아직"
                  )}
                </span>
                <Icon name="chevron_right" className={styles.chevron} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
