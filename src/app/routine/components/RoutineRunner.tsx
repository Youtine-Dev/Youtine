"use client";

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import { useProducts, useRoutines } from "@/lib/data";
import { localToday, medsFor, withMedSteps } from "@/lib/meds/insert";
import { useMeds } from "@/lib/meds/useMeds";
import { stepIcon } from "@/lib/stepIcon";
import {
  frozenRunMeds,
  markRunStep,
  RUN_START_KEY,
  type RunStart,
  setStepSkipped,
} from "@/lib/storage/history";
import { useStored } from "@/lib/storage/useStored";
import type { Product } from "@/types/skincare";

import { HowToList } from "./HowToList";
import styles from "./RoutineRunner.module.css";
import { RunHeader } from "./RunHeader";
import { StepActions } from "./StepActions";
import { StepTimer } from "./StepTimer";
import { StepWarnings } from "./StepWarnings";

/** 인라인 `null` 은 매 렌더 새 참조라 useStored 의 memo 를 무력화한다. */
const NO_RUN_START: RunStart | null = null;

/**
 * using_product(이름 문자열)를 저장된 제품과 정규화 매칭해 히어로 사진을 찾는다.
 * LLM 이 공백·대소문자를 바꿔 쓸 수 있어(계약 함정) 정규화 후 정확 일치 → 포함
 * 순으로 본다. 못 찾으면 null — 아이콘 폴백이 받는다(이름 표시는 별개로 유지).
 */
function findStepPhoto(
  usingProduct: readonly string[],
  products: readonly Product[],
): string | null {
  const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, "");
  for (const name of usingProduct) {
    const target = normalize(name);
    if (!target) continue;
    const matched =
      products.find((p) => normalize(p.productName) === target) ??
      products.find((p) => {
        const own = normalize(p.productName);
        return own.includes(target) || target.includes(own);
      });
    // 수행 화면은 내 선반이 전제라 개인 촬영본(thumbnail)을 우선한다.
    const photo = matched?.thumbnail ?? matched?.image;
    if (photo) return photo;
  }
  return null;
}

/**
 * 수행 화면의 클라이언트 경계.
 *
 * 루틴이 localStorage 로 옮겨가면서 **서버는 루틴을 모른다.** 그래서
 *  - `generateStaticParams` 가 성립하지 않는다(단계 수가 루틴마다 다르다) → 제거했다.
 *  - 404 판정도 서버의 `notFound()` 로 못 한다 → 여기서 판정한다.
 *
 * 페이지(`page.tsx`)는 서버 컴포넌트로 남기고 `params` 만 넘긴다 —
 * `"use client"` 를 페이지가 아니라 한 단계 아래인 여기에 둔다.
 */
export function RoutineRunner({
  routineId,
  step,
}: {
  routineId: string;
  step: string;
}) {
  const { ready, value: routines, error, errorMessage, retry } = useRoutines();
  // 히어로에 제품 사진을 얹기 위한 선반 조회 — 실패해도 아이콘 폴백이라 치명적이지 않다.
  const products = useProducts();
  /*
   * 바르는 약은 루틴에 저장하지 않고 **여기서** 끼운다(결정 Q7). URL 의 단계 번호는 약을 넣은 목록 기준이라
   * 약을 받기 전에 번호를 판정하면 마지막 약 단계가 "찾을 수 없어요"로 깜빡인다 — 둘 다 기다린다.
   * 약을 못 받아도 루틴은 그대로 하게 둔다(아래 안내만).
   */
  const meds = useMeds();
  const { value: runStart } = useStored<RunStart | null>(
    RUN_START_KEY,
    NO_RUN_START,
  );

  const routine = routines.find((item) => item.id === routineId);
  const index = Number(step) - 1;
  /*
   * 2단계부터는 1단계에서 찍어 둔 약 목록을 쓴다 — 도중에 목록이 바뀌어도 번호가 밀리지 않는다.
   * 1단계는 지금 목록(다시 서면 새로 찍는다 — 실패 뒤 '다시 시도'가 여기서 반영된다).
   */
  const frozen = index > 0 ? frozenRunMeds(runStart, routineId) : undefined;
  const runMeds =
    frozen ??
    (routine ? medsFor(meds.value, routine.time, localToday()) : undefined);
  const steps = routine ? withMedSteps(routine.steps, runMeds ?? []) : [];
  const valid =
    routine !== undefined &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < steps.length;

  /*
   * 로드에 실패한 사진 src 를 기억해 아이콘으로 폴백한다(m34, ProductCard 와 같은 방식).
   * src 자체를 기억하므로 다른 단계의 사진으로 바뀌면 자동으로 다시 시도한다.
   */
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);

  /*
   * 히어로(사진 영역)가 화면에서 사라졌을 때만 하단 고정 액션바를 띄운다
   * (사용자 요청 2026-08-20 — 다음 버튼은 평소 히어로 안에 있다).
   * 훅은 early return 앞에 있어야 하므로 여기 둔다.
   */
  const heroRef = useRef<HTMLDivElement>(null);
  const [heroVisible, setHeroVisible] = useState(true);
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeroVisible(entry.isIntersecting),
      // 히어로가 15% 미만으로 남았을 때 "사라졌다"로 본다 — 경계에서 덜컥거리지 않게.
      { threshold: 0.15 },
    );
    observer.observe(hero);
    return () => observer.disconnect();
    // ready/step 이 바뀌면 히어로 DOM 이 새로 그려질 수 있어 다시 관찰한다.
  }, [ready, index, routineId]);

  /*
   * 첫 단계에서 수행 시작 시각을 찍고, 이후 단계마다 위치를 남긴다 — 완료 화면·홈
   * '이어서 하기'는 별도 라우트라 메모리로 넘길 수 없다. 훅은 early return 앞에서
   * 무조건 호출해야 하므로 조건은 본문 안에 둔다.
   */
  const medsKnown = meds.ready || frozen !== undefined;
  useEffect(() => {
    if (!ready || !medsKnown || !valid) return;
    markRunStep(routineId, index + 1, index === 0 ? runMeds : undefined);
    // runMeds 는 매 렌더 새 배열이다 — 원본(meds.value, SWR 참조 유지)이 바뀔 때만 다시 찍는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, medsKnown, valid, index, routineId, meds.value]);

  // 아직 서버 응답 전이다. 여기서 "없음"으로 단정하면
  // 정상 루틴인데도 "찾을 수 없어요"가 한 번 깜빡였다가 사라진다.
  if (!ready || !medsKnown) return <DataState loading label="루틴" />;

  // 네트워크 실패를 "루틴 없음"으로 오판하면 안 되므로 404 판정보다 먼저 처리한다.
  if (error)
    return (
      <DataState error onRetry={retry} label="루틴" message={errorMessage} />
    );

  if (!routine || !valid) {
    return (
      <main className={styles.missing} role="alert">
        <Icon name="search_off" filled className={styles.missingIcon} />
        <h2 className={styles.missingTitle}>이 단계를 찾을 수 없어요</h2>
        <p className={styles.missingText}>
          루틴을 다시 만들었거나 주소가 잘못됐을 수 있어요.
        </p>
        <Link className={styles.missingCta} href="/routine">
          루틴 목록으로
        </Link>
      </main>
    );
  }

  const current = steps[index];
  const next = steps[index + 1];

  const nextHref = next
    ? (`/routine/${routineId}/${index + 2}` as Route)
    : (`/routine/${routineId}/done` as Route);
  // 약 이름이 선반 화장품 이름에 우연히 걸려 엉뚱한 사진이 뜨지 않게, 약 단계는 찾지 않는다.
  const matched = current.med
    ? null
    : findStepPhoto(current.usingProduct, products.value);
  const icon = current.med ? "medication" : stepIcon(current.routineName);
  const photo = matched !== brokenPhoto ? matched : null;
  /**
   * '다음'은 이 단계를 한 것으로, '건너뛰기'는 안 한 것으로 남긴다(I10).
   * 약 단계 id('med:…')도 여기 들어가지만 완료 화면이 `completedStepIds` 로 걸러 기록엔 빠진다.
   */
  const markStep = (skipped: boolean) => () =>
    setStepSkipped(routineId, current.id, skipped);

  return (
    <>
      <RunHeader title={routine.name} step={index + 1} total={steps.length} />

      <main className={styles.main}>
        <div className={styles.visual}>
          {/*
           * 히어로 = 큰 터치 영역(사용자 요청 2026-08-20):
           * 배경에 매칭된 제품 사진(없으면 아이콘 폴백), 상단은 즉시 표시되는
           * 큰 타이머(탭=일시정지), 하단은 이전(작게)+다음(크게) 버튼.
           */}
          <div
            ref={heroRef}
            className={`${styles.photo} ${photo ? styles.photoWithImg : ""}`}
          >
            {photo ? (
              <Image
                src={photo}
                alt=""
                fill
                unoptimized
                className={styles.photoImg}
                onError={() => setBrokenPhoto(photo)}
              />
            ) : (
              /*
                타이머가 있으면 아이콘은 타이머 묶음(숫자 위)으로 들어간다 — 정중앙 배경에
                두면 숫자와 겹친다(2026-11-02). 타이머가 없는 단계만 배경에 깐다.
              */
              current.estimatedTime <= 0 && (
                <Icon name={icon} filled className={styles.photoIcon} />
              )
            )}

            {/*
              제목(단계 칩·제품명)은 히어로 좌측 상단에 얹는다(사용자 요청
              2026-08-20). 링크가 없어 pointer-events 를 끊는다 — 탭은 타이머가 받는다.
            */}
            <div className={styles.heroIntro}>
              <p className={styles.meta}>
                <span className={styles.category}>{current.routineName}</span>
                {/* 소요 시간 칩은 없앴다 — 시간이 있는 단계엔 바로 아래 큰 타이머가 같은 값을 보여 준다. */}
                {/*
                  건너뛰기는 히어로에도 상시 둔다(r4 m26) — 하단 바는 히어로가 화면 밖일 때만 떠서
                  흔한 화면(390px·1024×768)에선 아예 안 보였고, 안 한 단계를 '다음'으로 넘겨
                  완료로 기록됐다. 다음 버튼과 떨어진 위쪽에 둬 젖은 손 오터치를 피한다.
                */}
                <Link
                  href={nextHref}
                  className={styles.heroSkip}
                  onClick={markStep(true)}
                >
                  건너뛰기
                </Link>
              </p>
              {/*
                using_product 는 제품 id 가 아니라 **이름 문자열**이다. 저장된 제품과
                정확히 안 맞을 수 있으므로 매칭에 실패해도 이름은 그대로 보여준다.
              */}
              <h2 className={styles.heroTitle}>
                {current.usingProduct.length > 0
                  ? current.usingProduct.join(" + ")
                  : current.routineName}
              </h2>
            </div>

            {/* estimated_time 은 초 단위 정수다 — 분이 아니다.
                0 이하면 잴 시간이 없다 — 타이머를 그리지 않는다(리뷰 m15).
                key: 단계가 바뀌면 이전 단계의 진행 중 타이머를 버린다(HowToList 와 동일). */}
            {current.estimatedTime > 0 && (
              <StepTimer
                key={current.id}
                seconds={current.estimatedTime}
                onPhoto={photo !== null}
                icon={photo ? undefined : icon}
              />
            )}

            <div className={styles.heroActions}>
              {index > 0 && (
                <Link
                  href={`/routine/${routineId}/${index}` as Route}
                  className={styles.heroPrev}
                  aria-label="이전 단계"
                >
                  <Icon name="arrow_back" />
                </Link>
              )}
              <Link
                href={nextHref}
                className={styles.heroNext}
                onClick={markStep(false)}
              >
                <span>
                  {next ? `다음: ${next.routineName}` : "루틴 마치기"}
                </span>
                <Icon name={next ? "arrow_forward" : "check"} />
              </Link>
            </div>
          </div>
        </div>

        <div className={styles.details}>
          {/* 고정된 목록으로 도는 중이면 지금 못 받아도 상관없다 */}
          {meds.error && !frozen && (
            <p className={styles.medLoadError} role="alert">
              <Icon name="error" size="sm" />
              <span>바르는 약을 불러오지 못했어요.</span>
              <button type="button" onClick={meds.retry}>
                다시 시도
              </button>
            </p>
          )}

          {current.med && (
            /*
              약 단계 — 이름(히어로 제목) + 사용자가 적은 의사 지침 원문 + 고지만(사용자 결정 2026-11-18).
              ⛔ 효능·용법 문구를 앱이 덧붙이지 않는다.
            */
            <section className={styles.med} aria-label="의사 지침">
              {current.med.instructions && (
                <p className={styles.medText}>{current.med.instructions}</p>
              )}
              <p className={styles.medNotice}>
                <Icon name="medical_information" size="sm" />
                의사·약사 지시를 따르세요.
              </p>
            </section>
          )}

          {/*
            순서는 사용법 → 주의사항 → 팁 (사용자 피드백 2026-08-20).
            지금 해야 할 일(사용법)이 첫눈에 오고, 안전(주의)이 참고(팁)보다 앞선다.
            단계가 바뀌면 체크 상태를 초기화한다(key).
          */}
          <HowToList key={current.id} items={current.howToUse} />

          <StepWarnings items={current.warning} />

          {current.tips.length > 0 && (
            <aside className={styles.expert}>
              <span className={styles.expertBadge} aria-hidden="true">
                <Icon name="spa" filled size="sm" />
              </span>
              <div>
                <p className={styles.expertLabel}>팁</p>
                <ul className={styles.tipList}>
                  {current.tips.map((tip) => (
                    <li key={tip} className={styles.expertText}>
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          )}
        </div>
      </main>

      {/*
        하단 고정 액션바는 히어로가 스크롤로 사라졌을 때만 나타난다 —
        평소의 다음 버튼은 히어로 안에 있다(사용자 요청 2026-08-20).
        768px+ 에서는 히어로가 sticky 라 사실상 항상 보이므로 바가 뜨지 않는다.
      */}
      {!heroVisible && (
        <StepActions
          nextHref={nextHref}
          nextLabel={next ? next.routineName : undefined}
          prevHref={
            index > 0 ? (`/routine/${routineId}/${index}` as Route) : undefined
          }
          onNext={markStep(false)}
          onSkip={markStep(true)}
        />
      )}
    </>
  );
}
