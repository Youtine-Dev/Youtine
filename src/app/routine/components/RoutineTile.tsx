import type { Route } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import {
  Equalizer,
  RoutineCover,
} from "@/components/RoutineCover/RoutineCover";
import type { Routine } from "@/types/skincare";

import { TIME_LABEL, totalMinutes } from "../routineTime";
import styles from "./RoutineTile.module.css";

/**
 * 가로 칸의 루틴 한 장: 플레이리스트 카드(2026-12-02 루틴 탭 개편).
 * 카드를 누르면 플레이리스트 화면, 커버 위 동그란 버튼은 바로 재생(시작·이어서·다시 하기).
 * 두 링크는 **형제**다. 링크 안에 링크를 넣으면 접근성 규칙 위반이고 누를 때 엉킨다.
 *
 * @param resumeStep 진행 중이면 이어서 할 단계(1부터, 범위 확인 끝난 값). 아니면 null.
 */
export function RoutineTile({
  routine,
  done,
  resumeStep,
}: {
  routine: Routine;
  done: boolean;
  resumeStep: number | null;
}) {
  const playing = resumeStep !== null;
  const minutes = totalMinutes(routine.steps);
  const action = playing ? "이어서 하기" : done ? "다시 하기" : "시작하기";

  return (
    <li className={styles.tile}>
      <Link href={`/routine/${routine.id}` as Route} className={styles.open}>
        <span className={styles.art}>
          <RoutineCover routine={routine} />
          {playing ? (
            <span className={styles.playing}>
              <Equalizer />
              진행 중
            </span>
          ) : (
            done && (
              <span className={styles.done} aria-hidden="true">
                <Icon name="check" size="sm" />
              </span>
            )
          )}
        </span>
        <span className={styles.name}>{routine.name}</span>
        <span className={styles.meta}>
          {TIME_LABEL[routine.time]} · {routine.steps.length}단계
          {/* 시간을 모르면(합 0) 생략한다. "0분"은 거짓말이다 */}
          {minutes !== null && ` · ${minutes}분`}
          {done && !playing && (
            <span className={styles.srOnly}> · 오늘 완료</span>
          )}
        </span>
      </Link>

      <Link
        href={`/routine/${routine.id}/${resumeStep ?? 1}` as Route}
        className={styles.play}
        aria-label={`${routine.name} ${action}`}
      >
        <Icon
          name={done && !playing ? "replay" : "play_arrow"}
          filled
          className={styles.playIcon}
        />
      </Link>
    </li>
  );
}

/** 칸 끝의 '만들기' 자리: 그룹이 비었을 때 카드 모양 그대로 다음 행동을 준다. */
export function AddTile({
  href,
  title,
  note,
}: {
  href: Route;
  title: string;
  note: string;
}) {
  return (
    <li className={styles.tile}>
      <Link href={href} className={styles.open}>
        <span className={`${styles.art} ${styles.add}`}>
          <Icon name="add" className={styles.addIcon} />
        </span>
        <span className={styles.name}>{title}</span>
        <span className={styles.meta}>{note}</span>
      </Link>
    </li>
  );
}
