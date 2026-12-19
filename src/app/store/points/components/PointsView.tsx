"use client";

import Link from "next/link";

import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import { usePoints } from "@/lib/data";
import {
  DAILY_ROUTINE_AWARD_CAP,
  daysToNextBonus,
  ROUTINE_POINTS,
  STREAK_BONUS,
  STREAK_EVERY,
} from "@/lib/points/rules";

import styles from "./PointsView.module.css";

const won = new Intl.NumberFormat("ko-KR");
const when = new Intl.DateTimeFormat("ko-KR", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const REASON_ICON: Record<string, string> = {
  welcome: "redeem",
  routine: "check_circle",
  streak: "local_fire_department",
  event: "celebration",
  purchase: "shopping_bag",
  refund: "undo",
};

/** 포인트 화면: 큰 잔액 → 모으는 법(규칙은 rules.ts 숫자 그대로) → 내역(그룹 목록). */
export function PointsView() {
  const points = usePoints();
  if (!points.ready) return <DataState loading label="포인트" />;
  if (points.error)
    return (
      <DataState
        error
        label="포인트"
        message={points.errorMessage}
        onRetry={points.retry}
      />
    );
  const { balance, streak, awardedToday, history } = points.value;

  return (
    <div className={styles.view}>
      <section className={styles.balance} aria-label="보유 포인트">
        <span className={styles.balanceLabel}>보유 포인트</span>
        <strong className={styles.balanceValue}>
          {won.format(balance)}
          <span>P</span>
        </strong>
        <span className={styles.balanceHint}>
          1P = 1원 · 이벤트 제품을 살 때 써요
        </span>
        <Link href="/store" className={styles.shop}>
          상점 가기
        </Link>
      </section>

      <section aria-labelledby="points-how">
        <h2 id="points-how" className={styles.groupHeader}>
          모으는 법
        </h2>
        <ul className={styles.group}>
          <li className={styles.rule}>
            <Icon name="check_circle" filled className={styles.ruleIcon} />
            <span className={styles.ruleText}>
              루틴 완료
              <small>
                하루 {DAILY_ROUTINE_AWARD_CAP}번까지 · 오늘 {awardedToday}번
                받음
              </small>
            </span>
            <strong>+{ROUTINE_POINTS}P</strong>
          </li>
          <li className={styles.rule}>
            <Icon
              name="local_fire_department"
              filled
              className={styles.ruleIcon}
            />
            <span className={styles.ruleText}>
              {STREAK_EVERY}일 연속
              <small>
                지금 연속 {streak}일 · {daysToNextBonus(streak)}일 남음
              </small>
            </span>
            <strong>+{STREAK_BONUS}P</strong>
          </li>
          <li className={styles.rule}>
            <Icon name="celebration" filled className={styles.ruleIcon} />
            <span className={styles.ruleText}>
              이벤트 플레이리스트
              <small>담아서 루틴을 하면 배수로 받아요</small>
            </span>
            <strong>×2~3</strong>
          </li>
        </ul>
      </section>

      <section aria-labelledby="points-history">
        <h2 id="points-history" className={styles.groupHeader}>
          내역
        </h2>
        {history.length === 0 ? (
          <p className={styles.empty}>아직 내역이 없어요.</p>
        ) : (
          <ul className={styles.group}>
            {history.map((entry) => (
              <li key={entry.id} className={styles.entry}>
                <span className={styles.entryIcon} aria-hidden="true">
                  <Icon
                    name={REASON_ICON[entry.reason] ?? "toll"}
                    filled
                    size="sm"
                  />
                </span>
                <span className={styles.entryText}>
                  <span className={styles.entryMemo}>
                    {entry.memo || "포인트"}
                  </span>
                  <time className={styles.entryTime} dateTime={entry.createdAt}>
                    {when.format(new Date(entry.createdAt))}
                  </time>
                </span>
                <strong
                  className={entry.delta > 0 ? styles.plus : styles.minus}
                >
                  {entry.delta > 0 ? "+" : "−"}
                  {won.format(Math.abs(entry.delta))}P
                </strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
