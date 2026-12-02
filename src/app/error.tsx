"use client";

import { useEffect } from "react";

import styles from "./status.module.css";

/**
 * 렌더링 중 예외가 터졌을 때 보여줄 화면.
 * App Router 규칙상 이 파일은 반드시 클라이언트 컴포넌트여야 한다.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // TODO: Sentry 등 에러 리포팅 도구를 붙일 자리
    console.error(error);
  }, [error]);

  return (
    <main id="main" className={styles.container}>
      {/* 다음 행동은 버튼이 말한다 — "잠시 후 다시 시도해 주세요"는 버튼과 같은 말이었다(요청 17). */}
      <h1 className={styles.title}>화면을 표시하지 못했어요</h1>
      <button type="button" onClick={reset} className={styles.action}>
        다시 시도
      </button>
    </main>
  );
}
