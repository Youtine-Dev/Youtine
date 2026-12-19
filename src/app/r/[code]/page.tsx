import type { Metadata, Route } from "next";
import Link from "next/link";
import { cache } from "react";

import { TIME_LABEL } from "@/app/routine/routineTime";
import { Icon } from "@/components/Icon";
import { RoutineCover } from "@/components/RoutineCover/RoutineCover";
import { TopAppBar } from "@/components/TopAppBar/TopAppBar";
import { currentUserId } from "@/lib/auth/anonUser";
import { featureFor } from "@/lib/discover/repo";
import { normalizeShareCode } from "@/lib/share/code";
import { sharedRoutineFor } from "@/lib/share/repo";
import { stepIcon } from "@/lib/stepIcon";

import { EventDeal } from "./components/EventDeal";
import { ShareActions } from "./components/ShareActions";
import styles from "./page.module.css";

// 보는 사람마다 다른 칸(이미 담았나·내 공유인가)이 있다. 요청마다 그린다.
export const dynamic = "force-dynamic";

/** 메타데이터와 본문이 같은 요청에서 한 번만 읽게 묶는다. */
const load = cache(async (raw: string) => {
  const code = normalizeShareCode(raw);
  return code ? sharedRoutineFor(code, await currentUserId()) : null;
});

const minutesOf = (steps: readonly { estimatedTime: number }[]) => {
  const seconds = steps.reduce((sum, step) => sum + step.estimatedTime, 0);
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;
};

/**
 * 카카오톡 미리보기: 카톡은 링크의 OG 메타데이터를 긁어 카드를 만든다(서버 HTML 에 있어야 한다).
 * 커버 이미지는 썸네일 기능(Part C: 저장소 S3 대기)이 붙으면 넣는다. 지금은 제목·설명만.
 * 검색 엔진에는 싣지 않는다. 링크를 받은 사람만 보는 공유다.
 */
export async function generateMetadata({
  params,
}: PageProps<"/r/[code]">): Promise<Metadata> {
  const shared = await load((await params).code).catch(() => null);
  if (!shared) return { title: "공유 루틴", robots: { index: false } };
  const title = shared.creatorName
    ? `@${shared.creatorName}의 ${shared.name}`
    : shared.name;
  const minutes = minutesOf(shared.steps);
  const description = `${TIME_LABEL[shared.time]} · ${shared.steps.length}단계${
    minutes ? ` · 약 ${minutes}분` : ""
  }. 유틴에서 따라 해 보세요`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    robots: { index: false },
  };
}

/**
 * 공유 루틴: 공유 코드·카톡 링크로 들어오면 **로그인 없이 바로** 루틴이 보인다(사용자 요청 2026-12-02).
 * 쓰인 제품이 상점에 있으면 상점으로 잇는다(홍보 효과: 인플루언서 루틴 = 상품 노출).
 * 처음 온 사람도 익명 쿠키가 자동으로 생겨 '따라 하는 루틴에 담기'가 바로 된다(`src/proxy.ts`).
 */
export default async function SharedRoutinePage({
  params,
}: PageProps<"/r/[code]">) {
  const shared = await load((await params).code);
  // 둘러보기 큐레이션(015): 크리에이터 역할, 열린 이벤트면 할인가로 담는 칸. 실패해도 공유 화면은 그린다.
  const feature = shared
    ? await featureFor(shared.code).catch(() => null)
    : null;

  return (
    <>
      <TopAppBar title="공유 루틴" />
      <main id="main" className={styles.main}>
        {!shared ? (
          <section className={styles.missing} role="alert">
            <Icon name="link_off" className={styles.missingIcon} />
            <h2 className={styles.missingTitle}>
              없거나 공유가 끝난 루틴이에요
            </h2>
            <p className={styles.missingText}>
              공유 코드를 다시 확인해 주세요.
            </p>
            <Link className={styles.missingCta} href="/routine">
              루틴 탭으로
            </Link>
          </section>
        ) : (
          <>
            <section className={styles.hero} aria-labelledby="shared-title">
              <RoutineCover
                routine={{ time: shared.time, condition: "" }}
                className={styles.heroCover}
              />
              <div className={styles.heroText}>
                <p className={styles.kicker}>
                  {shared.featured ? "추천 루틴" : "공유 루틴"}
                </p>
                <h2 id="shared-title" className={styles.title}>
                  {shared.name}
                </h2>
                {shared.creatorName && (
                  <p className={styles.creator}>
                    @{shared.creatorName}의 루틴
                    {feature?.creatorRole && (
                      <span className={styles.role}>
                        {" "}
                        · {feature.creatorRole}
                      </span>
                    )}
                  </p>
                )}
                {shared.summary && (
                  <p className={styles.summary}>{shared.summary}</p>
                )}
                <p className={styles.meta}>
                  {TIME_LABEL[shared.time]} · {shared.steps.length}단계
                  {minutesOf(shared.steps) !== null &&
                    ` · 약 ${minutesOf(shared.steps)}분`}
                  {shared.copies > 0 && ` · ${shared.copies}명이 담았어요`}
                </p>
              </div>
            </section>

            <ShareActions
              code={shared.code}
              name={shared.name}
              mine={shared.mine}
              savedRoutineId={shared.savedRoutineId}
            />

            {feature?.event && (
              <EventDeal code={shared.code} event={feature.event} />
            )}

            <ol className={styles.tracks} aria-label="단계">
              {shared.steps.map((step, index) => (
                <li key={index} className={styles.track}>
                  <span className={styles.trackNo}>{index + 1}</span>
                  <span className={styles.trackArt} aria-hidden="true">
                    <Icon name={stepIcon(step.routineName)} filled size="sm" />
                  </span>
                  <span className={styles.trackText}>
                    <span className={styles.trackTitle}>
                      {step.routineName}
                    </span>
                    {step.usingProduct.length > 0 && (
                      <span className={styles.trackSub}>
                        {step.usingProduct.map((name, i) => (
                          <span key={name}>
                            {i > 0 && " + "}
                            {shared.storeLinks[name] ? (
                              <Link
                                href={
                                  `/store/${shared.storeLinks[name]}` as Route
                                }
                                className={styles.storeLink}
                              >
                                {name}
                                <Icon name="storefront" size="sm" />
                              </Link>
                            ) : (
                              name
                            )}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  {step.estimatedTime > 0 && (
                    <span className={styles.trackTime}>
                      {Math.floor(step.estimatedTime / 60)}:
                      {String(step.estimatedTime % 60).padStart(2, "0")}
                    </span>
                  )}
                </li>
              ))}
            </ol>

            {/* 다른 사람이 만든 루틴이다. 피부에 맞는지는 쓰는 사람이 판단해야 한다(제품 안전 안내는 숨기지 않는다). */}
            <p className={styles.notice}>
              <Icon name="info" size="sm" />
              다른 사람이 만든 루틴이에요. 내 피부에 맞지 않으면 쓰지 마세요.
            </p>
          </>
        )}
      </main>
    </>
  );
}
