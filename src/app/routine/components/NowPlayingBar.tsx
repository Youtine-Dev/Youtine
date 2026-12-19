"use client";

import type { Route } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import {
  Equalizer,
  RoutineCover,
} from "@/components/RoutineCover/RoutineCover";
import { useRoutines, useRuns } from "@/lib/data";
import { localToday, runSteps } from "@/lib/meds/insert";
import { useMeds } from "@/lib/meds/useMeds";
import {
  activeRun,
  frozenRunMeds,
  RUN_START_KEY,
  type RunStart,
} from "@/lib/storage/history";
import { useStored } from "@/lib/storage/useStored";

import styles from "./NowPlayingBar.module.css";

/** 인라인 `null` 은 매 렌더 새 참조라 useStored 의 memo 를 무력화한다. */
const NO_RUN_START: RunStart | null = null;

/**
 * 미니 플레이어: 하다 만 루틴이 있으면 루틴 탭 아래(탭바 위)에 떠서 이어서 하게 한다(2026-12-02).
 * 진행 중 판정·단계 번호는 홈 '이어서 하기'와 같은 함수(`activeRun`·`runSteps`)라 둘이 어긋나지 않는다.
 * 막대 전체가 링크 하나다. 누르면 그 단계로 돌아간다.
 *
 * @param hideFor 이 루틴의 플레이리스트 화면이면 숨긴다(화면이 이미 '진행 중'을 보인다).
 */
export function NowPlayingBar({ hideFor }: { hideFor?: string }) {
  const routinesRes = useRoutines();
  const runsRes = useRuns();
  const meds = useMeds();
  const { value: runStart } = useStored<RunStart | null>(
    RUN_START_KEY,
    NO_RUN_START,
  );

  // 기록을 못 읽으면 끝난 수행을 '진행 중'으로 오판한다. 그때는 그리지 않는다.
  if (!routinesRes.ready || !runsRes.ready || !meds.ready) return null;
  if (routinesRes.error || runsRes.error) return null;

  const active = activeRun(runStart, routinesRes.value, runsRes.value);
  if (!active || active.routine.id === hideFor) return null;

  const { routine } = active;
  const steps = runSteps(
    routine,
    meds.value,
    localToday(),
    frozenRunMeds(runStart, routine.id),
  );
  // 단계 편집으로 줄었을 수 있다. 범위를 벗어나면 처음부터(홈과 같은 규칙).
  const step =
    Number.isInteger(active.step) &&
    active.step >= 1 &&
    active.step <= steps.length
      ? active.step
      : 1;
  const current = steps[step - 1];
  const title = current?.med ? current.med.drugName : current?.routineName;

  return (
    <>
      {/* 고정 막대가 페이지 끝 내용을 가리지 않게 같은 높이만큼 자리를 비운다 */}
      <div className={styles.spacer} aria-hidden="true" />
      <Link
        href={`/routine/${routine.id}/${step}` as Route}
        className={styles.bar}
        aria-label={`이어서 하기 — ${routine.name}, ${steps.length}단계 중 ${step}번째`}
      >
        <RoutineCover routine={routine} className={styles.cover} />
        <span className={styles.text}>
          <span className={styles.name}>{routine.name}</span>
          <span className={styles.sub}>
            <Equalizer />
            <span className={styles.subText}>
              {steps.length}단계 중 {step}번째{title && ` · ${title}`}
            </span>
          </span>
        </span>
        <span className={styles.play} aria-hidden="true">
          <Icon name="play_arrow" filled />
        </span>
        <span
          className={styles.progress}
          style={{ width: `${Math.round((step / steps.length) * 100)}%` }}
          aria-hidden="true"
        />
      </Link>
    </>
  );
}
