import { IngredientAlerts } from "./components/IngredientAlerts";
import { NextStepCard } from "./components/NextStepCard";
import { ScanCard } from "./components/ScanCard";
import { SkinHealthCard } from "./components/SkinHealthCard";
import { YoutineCat } from "./components/YoutineCat";

import { TopAppBar } from "@/components/TopAppBar/TopAppBar";

import styles from "./page.module.css";

export default function Home() {
  return (
    <>
      {/* 인사말 이름은 설정 모달에서 저장한 값(localStorage)을 TopAppBar 가 직접 읽는다. */}
      <TopAppBar title="홈" />

      <main id="main" className={styles.main}>
        {/* 홈의 얼굴 — 루틴을 안 할수록 더러워지는 고양이(2026-11-11). 맨 위 전폭. */}
        <div className={styles.full}>
          <YoutineCat />
        </div>

        <div className={styles.wide}>
          <SkinHealthCard />
        </div>

        <div className={styles.narrow}>
          <ScanCard />
        </div>

        <div className={styles.wide}>
          <NextStepCard />
        </div>

        <div className={styles.narrow}>
          <IngredientAlerts />
        </div>
      </main>
    </>
  );
}
