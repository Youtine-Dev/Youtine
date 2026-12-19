"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import { InfoTip } from "@/components/InfoTip/InfoTip";
import { deleteRoutines, useRoutines, useRuns } from "@/lib/data";
import { localToday, runSteps } from "@/lib/meds/insert";
import { useMeds } from "@/lib/meds/useMeds";
import {
  activeRun,
  frozenRunMeds,
  isSameLocalDay,
  RUN_START_KEY,
  type RunStart,
} from "@/lib/storage/history";
import { useStored } from "@/lib/storage/useStored";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import { useModalFocus } from "@/lib/useModalFocus";
import type { Routine } from "@/types/skincare";

import {
  FOLLOW_LIMIT,
  isBasicRoutine,
  isFocusRoutine,
  isFollowRoutine,
} from "../condition";
import styles from "./RoutineList.module.css";
import { AddTile, RoutineTile } from "./RoutineTile";
import { ShareCodeEntry } from "./ShareCodeEntry";

/** 인라인 `null` 은 매 렌더 새 참조라 useStored 의 memo 를 무력화한다. */
const NO_RUN_START: RunStart | null = null;

/**
 * 삭제 확인 모달 — 사용자 요청 2026-08-20 ("정말 삭제하시겠습니까"를 모달로).
 * 스크림·blur·스크롤 락은 앱의 다른 모달과 같은 규칙이다. 이 라우트는 탭 패널이
 * 아니라 이동 시 언마운트되므로 스크롤 락이 남는 문제(hidden 패널)와 무관하다.
 */
function DeleteConfirmModal({
  label,
  deleting,
  failed,
  onConfirm,
  onClose,
}: {
  label: string;
  deleting: boolean;
  failed: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useBodyScrollLock();

  /*
   * 열릴 때 포커스를 모달 안(취소)으로 옮기고, Tab 을 가두고, 닫히면 트리거로 돌려준다
   * (재검토 N5 · 3라운드 m31 — 예전엔 초기 포커스만 있어 Tab 이 배경으로 빠졌다).
   */
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useModalFocus(dialogRef, cancelRef);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, deleting]);

  return (
    <div
      ref={dialogRef}
      className={styles.confirmOverlay}
      role="dialog"
      aria-modal="true"
      aria-label={`${label} 삭제 확인`}
    >
      <div className={styles.confirmSheet}>
        <Icon name="delete" filled className={styles.confirmIcon} />
        <p className={styles.confirmTitle}>{label}을 삭제할까요?</p>
        <p className={styles.confirmText}>
          아침·저녁 모두 지워지고 되돌릴 수 없어요.
        </p>

        {failed && (
          <p className={styles.confirmError} role="alert">
            삭제하지 못했어요. 다시 시도해 주세요.
          </p>
        )}

        <div className={styles.confirmActions}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.confirmCancel}
            onClick={onClose}
            disabled={deleting}
          >
            취소
          </button>
          <button
            type="button"
            className={styles.confirmDelete}
            onClick={onConfirm}
            disabled={deleting}
          >
            {deleting ? "삭제 중…" : "삭제"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 세트 단위 삭제 — 버튼을 누르면 확인 모달이 뜬다.
 * `conditions` 는 화면 그룹에 실제로 보이는 condition 목록이다 — 그룹 판정(부정형)과
 * 삭제 범위가 어긋나지 않게 한다(재검토 N2).
 */
function DeleteRoutineSet({
  conditions,
  label,
}: {
  conditions: string[];
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleConfirm() {
    setDeleting(true);
    setFailed(false);
    try {
      await deleteRoutines(conditions);
      // 성공하면 routines 캐시 갱신으로 이 섹션의 목록이 비워진다.
      setOpen(false);
    } catch {
      // 모달을 열어 둔 채 에러를 보여 준다 — 닫아 버리면 실패를 알 수 없다.
      setFailed(true);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      {/* 칸 머리에 들어가므로 무엇을 지우는지 이름에 담는다 */}
      <button
        type="button"
        className={styles.delete}
        aria-label={`${label} 삭제`}
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        <Icon name="delete" size="sm" />
        삭제
      </button>

      {open && (
        <DeleteConfirmModal
          label={label}
          deleting={deleting}
          failed={failed}
          onConfirm={handleConfirm}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/**
 * 저장된 루틴 목록: 플레이리스트 칸(2026-12-02, 사용자 요청 "스포티파이 플레이리스트처럼").
 * '기본 루틴'·'내 루틴'·'따라 하는 루틴'이 각각 가로로 넘기는 칸이고, 루틴마다 정사각형 카드 한 장이다.
 * 내 루틴은 상한 없이 만든다(사용자 요청 2026-12-02: 옛 무료 2세트 상한·Pro 안내를 걷어 냈다).
 * 카드를 누르면 플레이리스트 화면(`/routine/<id>`), 커버 위 버튼은 바로 재생이다.
 * 단계 편집·완료 기록은 플레이리스트 화면으로 옮겼다(예전 펼침 카드 `RoutineCard`).
 *
 * 루틴이 localStorage 로 옮겨가면서 이 조각만 클라이언트가 된다 —
 * 페이지(`page.tsx`)와 `TopAppBar`·`WeekStrip` 은 서버 컴포넌트로 남는다.
 */
export function RoutineList() {
  const routinesRes = useRoutines();
  const runsRes = useRuns();
  // 진행 중 카드의 '이어서' 단계 번호가 수행 화면(약 포함 목록)과 같아야 한다. 약도 기다린다.
  const meds = useMeds();
  const { value: runStart } = useStored<RunStart | null>(
    RUN_START_KEY,
    NO_RUN_START,
  );
  // "오늘 완료" 표시가 기록에서 나오므로 둘 다 있어야 한 번에 정확히 그린다.
  if (!routinesRes.ready || !runsRes.ready || !meds.ready)
    return <DataState loading label="루틴" />;

  if (routinesRes.error || runsRes.error)
    return (
      <DataState
        error
        label="루틴"
        // 둘 다 실패할 수도 있다 — 먼저 있는 쪽(routines)의 메시지를 우선한다.
        message={routinesRes.errorMessage ?? runsRes.errorMessage}
        onRetry={() => {
          routinesRes.retry();
          runsRes.retry();
        }}
      />
    );

  const routines = routinesRes.value;
  const runs = runsRes.value;

  /*
   * "오늘 완료"는 **수행 기록에서 파생**한다(Step 7).
   * 예전에는 카드마다 로컬 state 로 토글했는데, 새로고침하면 풀리는 가짜 상태였고
   * 주간 달성률과도 어긋났다. 기록을 단일 출처로 삼으면 둘이 항상 일치한다.
   */
  const today = new Date();
  const doneToday = new Set(
    runs
      .filter((run) => isSameLocalDay(run.finishedAt, today))
      .map((run) => run.routineId),
  );

  if (routines.length === 0) {
    return (
      <section className={styles.empty} role="status">
        <Icon name="auto_awesome" filled className={styles.emptyIcon} />
        <h2 className={styles.emptyTitle}>아직 루틴이 없어요</h2>
        <Link className={styles.emptyCta} href="/routine/new">
          <Icon name="add_circle" filled size="sm" />
          루틴 만들기
        </Link>
        {/* 친구·인플루언서가 알려 준 코드로 처음 시작할 수도 있다 */}
        <div className={styles.emptyCode}>
          <ShareCodeEntry />
        </div>
      </section>
    );
  }

  /*
   * 하다 만 수행: 그 카드만 '진행 중'이고 재생 버튼이 그 단계로 보낸다.
   * 단계 편집으로 줄었을 수 있다. 범위를 벗어나면 처음부터(홈 '이어서 하기'와 같은 규칙).
   */
  const active = activeRun(runStart, routines, runs);
  let resumeStep: number | null = null;
  if (active) {
    const total = runSteps(
      active.routine,
      meds.value,
      localToday(),
      frozenRunMeds(runStart, active.routine.id),
    ).length;
    resumeStep =
      Number.isInteger(active.step) && active.step >= 1 && active.step <= total
        ? active.step
        : 1;
  }

  /*
   * 세 칸으로 나눠 보여준다. 저장이 조건 단위 교체라 **실제로 따로 사는 루틴**이다.
   * 한 칸에 섞으면 "다시 만들기"가 무엇을 지우는지 알 수 없다.
   *
   * 내 루틴은 세트(아침·저녁)마다 저장 단위가 따로라 계속 쌓인다. 새로 만든 세트가 앞에 온다.
   * 서버가 오래된 순(created_at, 시간대)으로 주므로 세트 순서만 뒤집는다. 세트 안 아침→저녁은 그대로(안정 정렬).
   */
  const focus = routines.filter((r) => isFocusRoutine(r.condition));
  const setOrder = [...new Set(focus.map((r) => r.condition))].reverse();
  focus.sort(
    (a, b) => setOrder.indexOf(a.condition) - setOrder.indexOf(b.condition),
  );
  // 공유로 담은 루틴은 기본도 내 루틴도 아니다. 달성률 분모에서 빠지는 따로 사는 칸(사용자 결정 2026-12-02)
  const follow = routines.filter((r) => isFollowRoutine(r.condition));
  const basic = routines.filter((r) => isBasicRoutine(r.condition));

  const tiles = (list: readonly Routine[]) =>
    list.map((routine) => (
      <RoutineTile
        key={routine.id}
        routine={routine}
        done={doneToday.has(routine.id)}
        resumeStep={active?.routine.id === routine.id ? resumeStep : null}
      />
    ));

  return (
    /* id 는 기록 섹션의 "루틴 보러 가기"가 가리키는 앵커다. */
    <div id="routines" className={styles.groups}>
      <section aria-labelledby="shelf-basic">
        <div className={styles.shelfHead}>
          <h2 id="shelf-basic" className={styles.heading}>
            기본 루틴
          </h2>
          {basic.length > 0 && (
            <div className={styles.headActions}>
              <Link
                className={styles.regenerate}
                href="/routine/new"
                aria-label="기본 루틴 다시 만들기"
              >
                <Icon name="refresh" size="sm" />
                다시 만들기
              </Link>
              <DeleteRoutineSet
                conditions={[...new Set(basic.map((r) => r.condition))]}
                label="기본 루틴"
              />
            </div>
          )}
        </div>

        <ul className={styles.shelf}>
          {basic.length === 0 ? (
            <AddTile
              href={"/routine/new" as Route}
              title="기본 루틴 만들기"
              note="아침·저녁 한 번에"
            />
          ) : (
            tiles(basic)
          )}
        </ul>
      </section>

      {/*
        내 루틴(옛 기타 루틴, 사용자 요청 2026-12-02): 상한 없이 만든다. 세트마다 저장 단위가 따로라
        새로 만들어도 이전 세트를 덮지 않는다. 다시 만들기·지우기는 세트 단위로 플레이리스트 화면에서 한다
        (칸 머리에 두면 여러 세트 중 무엇을 지우는지 알 수 없다). '만들기' 카드는 늘 맨 앞.
      */}
      <section aria-labelledby="shelf-mine">
        <div className={styles.shelfHead}>
          <div className={styles.headingRow}>
            <h2 id="shelf-mine" className={styles.heading}>
              내 루틴
            </h2>
            <InfoTip label="내 루틴이란">
              <p>
                피부 고민이나 특별한 상황에 맞춘 루틴이에요. 원하는 만큼 만들 수
                있어요.
              </p>
              <p>
                기본 루틴과 따로 저장돼요. 새로 만들어도 기본 루틴과 다른 내
                루틴은 그대로예요.
              </p>
              <p>
                <strong>내 고민</strong> 탭에 고민을 등록해 두면 그 내용으로
                채워져요.
              </p>
            </InfoTip>
          </div>
        </div>

        <ul className={styles.shelf}>
          <AddTile
            href={"/routine/new?focus=1" as Route}
            title="내 루틴 만들기"
            note={focus.length === 0 ? "고민에 맞춘 루틴" : "하나 더 만들기"}
          />
          {tiles(focus)}
        </ul>
      </section>

      {/*
        공유 코드·링크로 담은 다른 사람(인플루언서 포함)의 루틴: 공유마다 하나씩, 플레이리스트 화면에서 지운다.
        최대 개수 FOLLOW_LIMIT(내 루틴은 상한 없음).
      */}
      <section aria-labelledby="shelf-follow">
        <div className={styles.shelfHead}>
          <div className={styles.headingRow}>
            <h2 id="shelf-follow" className={styles.heading}>
              따라 하는 루틴
            </h2>
            <InfoTip label="따라 하는 루틴이란">
              <p>
                친구나 인플루언서가 공유한 루틴이에요. 공유 링크를 열거나 공유
                코드를 넣어 담아요.
              </p>
              {/* 달성률 기준은 홈 '루틴 잔디' ⓘ 한 곳에서 설명한다. 여기 따로 쓰면 계산이 바뀔 때 어긋난다 */}
              <p>
                기본 루틴·내 루틴과 따로 저장되고, {FOLLOW_LIMIT}개까지 담을 수
                있어요.
              </p>
            </InfoTip>
          </div>
        </div>
        {follow.length > 0 && <ul className={styles.shelf}>{tiles(follow)}</ul>}
        <ShareCodeEntry />
      </section>
    </div>
  );
}
