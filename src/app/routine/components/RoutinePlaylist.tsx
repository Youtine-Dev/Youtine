"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import useSWR from "swr";

import { ApiError } from "@/api/client";
import { fetchShare } from "@/api/shares";
import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import {
  Equalizer,
  RoutineCover,
} from "@/components/RoutineCover/RoutineCover";
import { InfoTip } from "@/components/InfoTip/InfoTip";
import {
  appendRun,
  deleteRoutines,
  saveRoutines,
  useRoutines,
  useRuns,
} from "@/lib/data";
import { localToday, medsFor, runSteps } from "@/lib/meds/insert";
import { useMeds } from "@/lib/meds/useMeds";
import { followCode } from "@/lib/share/code";
import { stepIcon } from "@/lib/stepIcon";
import {
  activeRun,
  frozenRunMeds,
  isSameLocalDay,
  RUN_START_KEY,
  type RunStart,
} from "@/lib/storage/history";
import { useStored } from "@/lib/storage/useStored";
import type { Routine, RoutineStep } from "@/types/skincare";

import { isFocusRoutine, isFollowRoutine } from "../condition";
import { routineSummary } from "../hooks/useRoutineGenerate";
import { TIME_LABEL, totalMinutes } from "../routineTime";
import { NowPlayingBar } from "./NowPlayingBar";
import styles from "./RoutinePlaylist.module.css";
import { ShareSheet } from "./ShareSheet";

/** 인라인 `null` 은 매 렌더 새 참조라 useStored 의 memo 를 무력화한다. */
const NO_RUN_START: RunStart | null = null;

/** 서버가 준 실패 사유를 우선 보여 준다. "형식이 올바르지 않습니다" 같은 안내가 훨씬 유용하다. */
function saveErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    const body = error.body as { message?: unknown } | null;
    if (typeof body?.message === "string") return body.message;
  }
  return "저장하지 못했어요. 다시 시도해 주세요.";
}

/** 트랙 길이 표기: 초 → "1:30". 시간을 모르면(0) 그리지 않는다. */
function formatDuration(seconds: number): string | null {
  if (!(seconds > 0)) return null;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
}

/**
 * 플레이리스트 화면: 루틴 하나를 앨범처럼 보인다(2026-12-02 루틴 탭 개편).
 * 큰 커버 · 이름 · 큰 재생 버튼, 단계는 트랙 목록(누르면 그 단계부터 수행).
 *
 * 예전 목록 카드(`RoutineCard`)의 기능을 그대로 옮겼다:
 *  - 완료 기록: 실제 수행 기록(appendRun)을 남긴다(사용자 피드백 2026-08-20). 재시도는 같은 시각(m1).
 *  - 단계 편집(위·아래·삭제): 단계 하나 빼자고 AI 재생성(90초)을 돌릴 이유가 없다. 같은 조건의 형제를
 *    함께 저장한다(조건 단위 교체라 하나만 보내면 짝이 지워진다).
 *  - 편집 중에는 시작 경로를 막는다(r4 m29): 저장본으로 실행되고 초안이 말없이 사라졌다.
 * 트랙 번호는 수행 화면과 같은 목록(`runSteps`: 오늘 끼울 약 포함)이라 누른 트랙이 그대로 열린다.
 */
export function RoutinePlaylist({ routineId }: { routineId: string }) {
  const routinesRes = useRoutines();
  const runsRes = useRuns();
  const meds = useMeds();
  const { value: runStart } = useStored<RunStart | null>(
    RUN_START_KEY,
    NO_RUN_START,
  );

  const [marking, setMarking] = useState(false);
  /** 완료 기록의 시각. 재시도가 같은 값을 재사용해 서버 멱등 키에 수렴한다(m1). */
  const markedAtRef = useRef<string | null>(null);
  const [markError, setMarkError] = useState(false);
  /** 편집 초안. `null` = 보기 모드: 저장 버튼으로만 반영한다(취소로 되돌릴 수 있어야 한다). */
  const [draft, setDraft] = useState<RoutineStep[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  /** 따라 하는 루틴·내 루틴 세트 지우기: 한 번 더 묻는다(되돌릴 수 없다) */
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** 확인을 취소하면 포커스를 '삭제' 버튼으로 돌린다. 취소 버튼이 사라지며 페이지 맨 위로 빠지지 않게 */
  const deleteRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  /*
   * 공유로 담은 루틴이면 원본 공유의 만든 사람·담은 수를 보인다(홍보: "@이름의 루틴").
   * 훅은 early return 앞이어야 해서 목록에서 바로 찾는다. 공유가 철회됐으면 404 → 표시만 빠진다.
   */
  const sourceCode = followCode(
    routinesRes.value.find((item) => item.id === routineId)?.condition ?? "",
  );
  const source = useSWR(
    sourceCode ? `/shares/${sourceCode}` : null,
    () => fetchShare({ code: sourceCode ?? "" }),
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  // 약을 받기 전에 번호를 매기면 수행 화면과 어긋난다. 셋 다 기다린다(RoutineRunner 와 같은 이유).
  if (!routinesRes.ready || !runsRes.ready || !meds.ready)
    return <DataState loading label="루틴" />;

  if (routinesRes.error)
    return (
      <DataState
        error
        label="루틴"
        message={routinesRes.errorMessage}
        onRetry={routinesRes.retry}
      />
    );

  const routine = routinesRes.value.find((item) => item.id === routineId);
  // 지운 직후엔 목록 갱신이 루틴 탭 이동보다 먼저 그려진다. '찾을 수 없어요'(alert)를 읽히지 않게.
  if (!routine && deleting) return <DataState loading label="루틴" />;
  if (!routine) {
    return (
      <section className={styles.missing} role="alert">
        <Icon name="search_off" filled className={styles.missingIcon} />
        <h2 className={styles.missingTitle}>이 루틴을 찾을 수 없어요</h2>
        <p className={styles.missingText}>
          다시 만들었거나 지운 루틴일 수 있어요.
        </p>
        <Link className={styles.missingCta} href="/routine">
          루틴 목록으로
        </Link>
      </section>
    );
  }

  const runs = runsRes.error ? [] : runsRes.value;
  const done = runs.some(
    (run) =>
      run.routineId === routine.id &&
      isSameLocalDay(run.finishedAt, new Date()),
  );
  const today = localToday();
  const tracks = runSteps(
    routine,
    meds.value,
    today,
    frozenRunMeds(runStart, routine.id),
  );
  const active = activeRun(runStart, [routine], runs);
  const playingStep =
    active && active.step >= 1 && active.step <= tracks.length
      ? active.step
      : null;
  const medCount = medsFor(meds.value, routine.time, today).length;
  const mine = isFocusRoutine(routine.condition);
  /*
   * 지우기는 저장 단위(세트)로 한다. 함께 지워질 짝을 **이름으로** 알린다. 내 루틴은 세트가 여러 개고
   * 이름·커버가 비슷할 수 있어 카드만으론 어느 것이 짝인지 모른다(2026-12-04 리뷰).
   */
  const partners = routinesRes.value.filter(
    (item) => item.condition === routine.condition && item.id !== routine.id,
  );
  const minutes = totalMinutes(draft ?? routine.steps);
  const action =
    playingStep !== null ? "이어서 하기" : done ? "다시 하기" : "시작하기";

  /** 러너 완주(RoutineDone)와 같은 규칙: 전 단계를 완료로 기록한다. */
  async function markDone(target: Routine) {
    setMarking(true);
    setMarkError(false);
    try {
      /*
       * 실패 후 재시도할 때 **같은 시각을 다시 쓴다**(m1). 서버의 멱등 키가
       * `(user, routine, started_at)` 이라, 재시도마다 새 시각이면 같은 수행이 2행이 된다.
       */
      markedAtRef.current ??= new Date().toISOString();
      const now = markedAtRef.current;
      await appendRun({
        routineId: target.id,
        startedAt: now,
        finishedAt: now,
        completedStepIds: target.steps.map((step) => step.id),
      });
      // 성공하면 비운다(M12): 자정을 넘겨 다시 누르면 어제 시각으로 수렴해 오늘 기록이 안 남는다.
      markedAtRef.current = null;
    } catch {
      setMarkError(true);
    } finally {
      setMarking(false);
    }
  }

  /** 자리 맞바꾸기. 범위를 벗어나면 그대로 둔다(버튼은 어차피 disabled 다). */
  function moveStep(index: number, delta: number) {
    setDraft((current) => {
      if (!current) return current;
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeStep(index: number) {
    // 단계 0개 루틴은 의미가 없다. 마지막 1개는 남긴다(버튼도 disabled).
    setDraft((current) =>
      current && current.length > 1
        ? current.filter((_, i) => i !== index)
        : current,
    );
  }

  async function saveDraft(target: Routine) {
    if (!draft) return;
    /*
     * 목록을 못 읽은 상태에서 저장하면 형제 루틴을 빠뜨린 채 조건을 교체한다 = 데이터 손실.
     * 내 루틴이 목록에 없는 경우(캐시가 낡음)도 같은 이유로 막는다.
     */
    const siblings = routinesRes.value.filter(
      (item) => item.condition === target.condition,
    );
    if (
      !routinesRes.ready ||
      routinesRes.error ||
      !siblings.some((item) => item.id === target.id)
    ) {
      setSaveError("루틴 목록을 불러오지 못해 저장할 수 없어요.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      // 같은 조건의 루틴을 **전부** 보낸다. id 를 함께 보내 서버가 유지한다(I9): 기록·달성률이 이어진다.
      await saveRoutines(
        siblings.map((item) =>
          item.id === target.id
            ? { ...item, summary: routineSummary(draft), steps: draft }
            : item,
        ),
      );
      setDraft(null);
    } catch (error) {
      // 실패하면 초안을 유지한다. 여기서 비우면 편집 내용이 조용히 사라진다.
      setSaveError(saveErrorText(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className={styles.hero} aria-labelledby="playlist-title">
        <RoutineCover routine={routine} className={styles.heroCover} />
        <div className={styles.heroText}>
          <p className={styles.kicker}>
            {isFollowRoutine(routine.condition)
              ? "따라 하는 루틴"
              : mine
                ? "내 루틴"
                : "기본 루틴"}
          </p>
          <h2 id="playlist-title" className={styles.title}>
            {routine.name}
          </h2>
          {source.data?.creatorName && (
            <p className={styles.creator}>
              @{source.data.creatorName}의 루틴
              {source.data.copies > 1 &&
                ` · ${source.data.copies}명이 따라 하는 중`}
            </p>
          )}
          {routine.summary && (
            <p className={styles.summary}>{routine.summary}</p>
          )}
          <p className={styles.meta}>
            {/* 편집 중에는 초안 기준으로 센다. 저장 전에 결과를 미리 보여 준다 */}
            {TIME_LABEL[routine.time]} · {(draft ?? routine.steps).length}단계
            {minutes !== null && ` · 약 ${minutes}분`}
            {/* 수행 때 끼울 바르는 약(오늘·이 시간대). '약 N분'과 헷갈리지 않게 '바르는 약'으로. */}
            {medCount > 0 && ` · 바르는 약 ${medCount}개`}
            {done && " · 오늘 완료"}
          </p>
        </div>
      </section>

      <div className={styles.controls}>
        {draft ? (
          <>
            <button
              type="button"
              className={styles.primaryPill}
              onClick={() => void saveDraft(routine)}
              disabled={saving}
            >
              <Icon name="check" size="sm" />
              {saving ? "저장 중…" : "저장"}
            </button>
            <button
              type="button"
              className={styles.pill}
              onClick={() => {
                setDraft(null);
                setSaveError(null);
              }}
              disabled={saving}
            >
              취소
            </button>
            {/* 서버가 루틴 id 를 유지하므로(I9) 기록은 이어진다. 달라지는 건 분모뿐이다(achievement.ts). */}
            <InfoTip label="저장 시 기록·달성률" className={styles.tip}>
              <p>오늘 완료와 수행 기록은 그대로예요.</p>
              <p>이번 주 달성률은 바뀐 단계 수 기준으로 다시 계산돼요.</p>
            </InfoTip>
          </>
        ) : (
          <>
            {/* 이미 오늘 완료면 기록할 게 없다. 버튼을 숨긴다. */}
            {!done && (
              <button
                type="button"
                className={styles.pill}
                onClick={() => void markDone(routine)}
                disabled={marking}
              >
                <Icon name="check" size="sm" />
                {marking ? "기록 중…" : "완료"}
              </button>
            )}
            <button
              type="button"
              className={styles.pill}
              aria-label={`${routine.name} 단계 편집`}
              onClick={() => {
                setSaveError(null);
                setConfirmDelete(false);
                setDraft(routine.steps);
              }}
            >
              <Icon name="edit" size="sm" />
              편집
            </button>
            {/*
              직접 만든 루틴은 공유, 받은 루틴은 원본 공유 화면으로: 받은 루틴을 다시 공유하면 만든 사람 표시가
              사라진다(원본 링크를 보내는 게 맞다). 받은 루틴·내 루틴은 여기서 세트 단위로 지운다
              (내 루틴은 개수 제한이 없어 루틴 탭 칸 머리에서는 어느 세트인지 가릴 수 없다).
            */}
            {sourceCode ? (
              <>
                <Link
                  href={`/r/${sourceCode}` as Route}
                  className={styles.pill}
                >
                  <Icon name="ios_share" size="sm" />
                  원본 보기
                </Link>
                <button
                  ref={deleteRef}
                  type="button"
                  className={styles.pill}
                  aria-label={`${routine.name} 삭제`}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Icon name="delete" size="sm" />
                  삭제
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.pill}
                onClick={() => setSharing(true)}
              >
                <Icon name="ios_share" size="sm" />
                공유
              </button>
            )}
            {mine && (
              <>
                <Link
                  href={
                    `/routine/new?focus=1&set=${encodeURIComponent(routine.condition)}` as Route
                  }
                  className={styles.pill}
                  aria-label={`${routine.name} 다시 만들기`}
                >
                  <Icon name="refresh" size="sm" />
                  다시 만들기
                </Link>
                <button
                  ref={deleteRef}
                  type="button"
                  className={styles.pill}
                  aria-label={`${routine.name} 삭제`}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Icon name="delete" size="sm" />
                  삭제
                </button>
              </>
            )}
            <Link
              href={`/routine/${routine.id}/${playingStep ?? 1}` as Route}
              className={styles.bigPlay}
              aria-label={`${routine.name} ${action}`}
            >
              <Icon
                name={done && playingStep === null ? "replay" : "play_arrow"}
                filled
                className={styles.bigPlayIcon}
              />
            </Link>
          </>
        )}
      </div>

      {confirmDelete && (
        <div className={styles.confirm} role="alert">
          <span>
            이 루틴을 지울까요?
            {partners.length > 0 &&
              ` 같은 세트인 ${partners.map((item) => `‘${item.name}’`).join("·")}도 함께 지워져요.`}{" "}
            수행 기록은 남아요.
          </span>
          <button
            type="button"
            className={styles.dangerPill}
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              try {
                await deleteRoutines([routine.condition]);
                router.push("/routine");
              } catch {
                setDeleting(false);
                setSaveError("지우지 못했어요. 다시 시도해 주세요.");
              }
            }}
          >
            {deleting ? "지우는 중…" : "지우기"}
          </button>
          <button
            type="button"
            className={styles.pill}
            disabled={deleting}
            onClick={() => {
              // 지우기 실패 문구는 이 확인과 함께 닫는다(편집 오류와 같은 줄을 쓴다)
              setConfirmDelete(false);
              setSaveError(null);
              deleteRef.current?.focus();
            }}
          >
            취소
          </button>
        </div>
      )}

      {markError && (
        <p className={styles.error} role="alert">
          완료를 기록하지 못했어요. 다시 시도해 주세요.
        </p>
      )}
      {saveError && (
        <p className={styles.error} role="alert">
          {saveError}
        </p>
      )}

      {draft ? (
        /*
          편집 목록: 루틴 단계만(약 단계는 '내 고민'에서 바꾼다). 드래그 대신 버튼인 이유는 터치와
          키보드가 같은 조작을 쓰기 때문이다. 행은 step.id 로 keyed 라 순서를 바꿔도 포커스가 따라간다.
        */
        <ol className={styles.tracks} aria-label="단계 편집">
          {draft.map((step, index) => (
            <li key={step.id} className={styles.editRow}>
              <span className={styles.trackNo}>{index + 1}</span>
              <span className={styles.trackText}>
                <span className={styles.trackTitle}>{step.routineName}</span>
              </span>
              <span className={styles.editButtons}>
                <button
                  type="button"
                  className={styles.editButton}
                  aria-label={`${step.routineName} 위로`}
                  disabled={index === 0 || saving}
                  onClick={() => moveStep(index, -1)}
                >
                  <Icon name="arrow_upward" size="sm" />
                </button>
                <button
                  type="button"
                  className={styles.editButton}
                  aria-label={`${step.routineName} 아래로`}
                  disabled={index === draft.length - 1 || saving}
                  onClick={() => moveStep(index, 1)}
                >
                  <Icon name="arrow_downward" size="sm" />
                </button>
                <button
                  type="button"
                  className={`${styles.editButton} ${styles.editRemove}`}
                  aria-label={`${step.routineName} 삭제`}
                  disabled={draft.length === 1 || saving}
                  onClick={() => removeStep(index)}
                >
                  <Icon name="close" size="sm" />
                </button>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <ol className={styles.tracks} aria-label="단계">
          {tracks.map((step, index) => {
            const number = index + 1;
            const playing = number === playingStep;
            const duration = formatDuration(step.estimatedTime);
            // using_product 는 id 가 아니라 이름 문자열이다(매칭 보장 없음): 이름을 그대로 보인다.
            const sub = step.med
              ? "바르는 약"
              : step.usingProduct.join(" + ") || null;
            return (
              <li key={step.id}>
                <Link
                  href={`/routine/${routine.id}/${number}` as Route}
                  className={`${styles.track} ${playing ? styles.trackPlaying : ""}`}
                  aria-current={playing ? "step" : undefined}
                >
                  <span className={styles.trackNo}>
                    {playing ? <Equalizer /> : number}
                  </span>
                  <span
                    className={`${styles.trackArt} ${step.med ? styles.trackArtMed : ""}`}
                    aria-hidden="true"
                  >
                    <Icon
                      name={
                        step.med ? "medication" : stepIcon(step.routineName)
                      }
                      filled
                      size="sm"
                    />
                  </span>
                  <span className={styles.trackText}>
                    <span className={styles.trackTitle}>
                      {step.med ? step.med.drugName : step.routineName}
                    </span>
                    {sub && <span className={styles.trackSub}>{sub}</span>}
                  </span>
                  {duration && (
                    <span className={styles.trackTime}>{duration}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      {sharing && (
        <ShareSheet routine={routine} onClose={() => setSharing(false)} />
      )}

      {/* 다른 루틴을 하다 만 경우만 뜬다. 이 루틴이면 위 트랙이 이미 '재생 중'을 보인다. */}
      <NowPlayingBar hideFor={routine.id} />
    </>
  );
}
