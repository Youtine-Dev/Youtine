import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";

import { isMineSetValue } from "../condition";
import { RoutineForm } from "./components/RoutineForm";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "루틴 만들기",
};

/**
 * 루틴 생성 화면.
 *
 * 페이지는 서버 컴포넌트로 두고 폼만 클라이언트다 — 생성 입력·진행 상태가 전부 폼
 * 안에서만 필요하므로 `"use client"` 를 leaf 에 유지한다.
 *
 * `?focus=1` 이면 **내 루틴**(옛 기타 루틴)을 새 세트로 만든다("내 고민" 탭·루틴 탭에서 들어오는 길).
 * `&set=<저장값>` 이 붙으면 그 세트를 다시 만든다(플레이리스트 화면의 '다시 만들기').
 * 쿼리는 서버에서 읽어 prop 으로 내린다 — `useSearchParams` 를 쓰면 이 페이지 전체가
 * Suspense 경계를 요구하게 된다.
 */
export default async function NewRoutinePage({
  searchParams,
}: PageProps<"/routine/new">) {
  const { focus, set } = await searchParams;
  const mine = focus === "1";
  // 내 루틴 저장값 그대로가 아니면(손으로 고친 주소 등) 새 세트로 만든다. 다른 세트·기본 루틴을 덮지 않게.
  const replaceSet =
    mine && typeof set === "string" && isMineSetValue(set) ? set : undefined;

  return (
    <>
      <PageHeader
        title={
          replaceSet
            ? "내 루틴 다시 만들기"
            : mine
              ? "내 루틴 만들기"
              : "루틴 만들기"
        }
      />

      <main id="main" className={styles.main}>
        <RoutineForm focus={mine} set={replaceSet} />
      </main>
    </>
  );
}
