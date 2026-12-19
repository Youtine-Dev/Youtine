"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { Icon } from "@/components/Icon";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import { useModalFocus } from "@/lib/useModalFocus";

import styles from "./InfoTip.module.css";

/**
 * ⓘ 설명 — 화면엔 꼭 필요한 말만 두고, 알면 좋은 설명은 눌렀을 때만 연다(사용자 요청 2026-11-18
 * "UI 에 글이 너무 많다 — 글이 필요하면 모달 등 다른 방식으로").
 *
 * ⛔ 안전 정보(주의 성분·사용 시 주의)와 오류의 다음 행동은 여기로 숨기지 않는다 — 보여야 하는 글이다.
 *
 * 다른 모달 안에서도 쓴다. 바깥 모달의 Esc 가드는 자기 안에 `role="dialog"` 가 있으면 물러나고
 * (useModalFocus·각 모달의 Esc 처리), 이 창은 Esc 를 먹어 한 단계만 닫힌다.
 */
export function InfoTip({
  label,
  title,
  children,
  className,
}: {
  /** 버튼의 접근 가능한 이름 — "무엇에 대한 설명"인지. 예: "잔디 계산 방법" */
  label: string;
  /** 창 제목. 없으면 label */
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${styles.trigger} ${className ?? ""}`}
        onClick={() => setOpen(true)}
        aria-label={label}
        aria-haspopup="dialog"
      >
        <Icon name="info" size="sm" />
      </button>
      {open && (
        <InfoSheet title={title ?? label} onClose={() => setOpen(false)}>
          {children}
        </InfoSheet>
      )}
    </>
  );
}

function InfoSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useBodyScrollLock();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalFocus(dialogRef, closeRef);
  const titleId = useId();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // 바깥 모달까지 같이 닫히지 않게 — 이 창이 맨 위다.
      event.stopImmediatePropagation();
      onClose();
    };
    // 캡처 단계 — 바깥 모달의 window 리스너보다 먼저 받아야 막을 수 있다.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  return (
    <div
      ref={dialogRef}
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      // 읽기만 하는 창이라 바깥을 눌러도 닫는다.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.sheet}>
        <div className={styles.bar}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="닫기"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
