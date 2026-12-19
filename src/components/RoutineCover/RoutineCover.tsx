import { Icon } from "@/components/Icon";
import type { Routine } from "@/types/skincare";

import { isFocusRoutine } from "@/app/routine/condition";
import { TIME_ICON, TIME_LABEL } from "@/app/routine/routineTime";
import styles from "./RoutineCover.module.css";

/**
 * 루틴 커버: 플레이리스트 앨범 아트 자리(2026-12-02 루틴 탭 개편).
 * 사용자가 고른 썸네일이 생기기 전까지 시간대(아침·저녁)와 그룹(내 루틴)으로 그림을 만든다.
 * 크기는 부모가 정한다(정사각형, 폭 100%): 루틴 탭(카드·플레이리스트·미니 플레이어)과 공유 화면(`/r/<코드>`)이 같이 쓴다.
 * 장식이라 스크린리더에서 숨긴다. 이름·시간대는 옆 글자가 전한다.
 */
export function RoutineCover({
  routine,
  className,
}: {
  routine: Pick<Routine, "time" | "condition">;
  className?: string;
}) {
  const tone = isFocusRoutine(routine.condition)
    ? styles.focus
    : styles[routine.time];
  return (
    <span
      className={[styles.cover, tone, className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <Icon name={TIME_ICON[routine.time]} filled className={styles.glyph} />
      <span className={styles.label}>{TIME_LABEL[routine.time]}</span>
    </span>
  );
}

/** '재생 중' 막대 셋: 진행 중인 루틴·단계 표시. 움직임을 줄이면 멈춘 막대로 남는다. */
export function Equalizer({ className }: { className?: string }) {
  return (
    <span
      className={[styles.eq, className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
    </span>
  );
}
