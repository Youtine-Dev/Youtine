import { TopAppBar } from "@/components/TopAppBar/TopAppBar";

import { CatHero } from "./components/CatHero";
import { EventBanner } from "./components/EventBanner";
import { IngredientAlerts } from "./components/IngredientAlerts";
import { SkinHealthCard } from "./components/SkinHealthCard";
import { TodayLabel } from "./components/TodayLabel";
import { TodayRoutines } from "./components/TodayRoutines";
import styles from "./page.module.css";

/**
 * 홈(2026-12-19 개편, docs/plans/2026-12-19-apple-ui-ir D2·D5).
 * 주인공은 고양이 유틴과 그 한마디, 화면의 주요 행동은 '같이 씻자' 하나다.
 * 그 아래 오늘 루틴(했는지), 이벤트 플레이리스트, 루틴 잔디, 성분 알림.
 */
export default function Home() {
  return (
    <>
      <TopAppBar title="홈" eyebrow={<TodayLabel />} />

      <main id="main" className={styles.main}>
        <div className={styles.full}>
          <CatHero />
        </div>

        <div className={styles.wide}>
          <TodayRoutines />
        </div>

        <div className={styles.narrow}>
          <EventBanner />
        </div>

        <div className={styles.wide}>
          <SkinHealthCard />
        </div>

        <div className={styles.narrow}>
          <IngredientAlerts />
        </div>
      </main>
    </>
  );
}
