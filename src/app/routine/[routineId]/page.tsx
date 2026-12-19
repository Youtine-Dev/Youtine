import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";

import { RoutinePlaylist } from "../components/RoutinePlaylist";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "루틴",
};

/**
 * 루틴 플레이리스트 화면(2026-12-02): 루틴 탭의 카드를 누르면 온다.
 * 수행 화면(`/routine/<id>/<단계>`)과 달리 몰입 화면이 아니라 탭바가 남는다(`IMMERSIVE_PATH` 는 끝 슬래시가 있어야 걸린다).
 *
 * 루틴은 사용자별 서버 데이터를 클라이언트가 SWR 로 읽는다. 페이지는 `params` 만 넘기는 껍데기다
 * (수행·완료 화면과 같은 구조). 없는 루틴 판정도 클라이언트가 한다.
 */
export default async function RoutinePlaylistPage({
  params,
}: PageProps<"/routine/[routineId]">) {
  const { routineId } = await params;

  return (
    <>
      <PageHeader title="루틴" />
      <main id="main" className={styles.main}>
        <RoutinePlaylist routineId={routineId} />
      </main>
    </>
  );
}
