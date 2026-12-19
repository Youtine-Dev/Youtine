"use client";

import { useEffect, useId, useRef, useState } from "react";

import { createShare, revokeShare } from "@/api/shares";
import { toMessage } from "@/app/scan/hooks/useProductRegister";
import { Icon } from "@/components/Icon";
import { formatShareCode } from "@/lib/share/code";
import { useStored } from "@/lib/storage/useStored";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import { useModalFocus } from "@/lib/useModalFocus";
import type { Routine } from "@/types/skincare";

import styles from "./ShareSheet.module.css";

/** 상단바 설정의 표시 이름(TopAppBar `NAME_KEY`): 공유 이름 기본값으로 채운다. */
const NAME_KEY = "user-name";
const MAX_NAME = 20;

/**
 * 루틴 공유 시트(2026-12-02): 공유 코드·링크를 만들고 복사하거나 휴대폰 공유창(카카오톡 등)으로 보낸다.
 * 카카오 SDK 카드는 나중(결정 Q4: 앱 등록 필요). 링크를 카톡에 붙이면 공유 화면의 OG 로 미리보기가 뜬다.
 * 같은 루틴을 다시 공유하면 같은 코드가 지금 내용으로 바뀐다(서버가 처리).
 */
export function ShareSheet({
  routine,
  onClose,
}: {
  routine: Routine;
  onClose: () => void;
}) {
  useBodyScrollLock();
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useModalFocus(dialogRef, nameRef);
  const titleId = useId();
  const nameId = useId();

  const savedName = useStored<string>(NAME_KEY, "");
  /** null = 아직 안 고침 → 저장된 이름을 보인다 */
  const [name, setName] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const shownName = name ?? (savedName.ready ? savedName.value : "");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, busy]);

  const url = code ? `${window.location.origin}/r/${code}` : "";
  // 카카오톡 인앱 브라우저의 지원 여부는 확인 못 했다(설계서): 기능 감지로만 보인다.
  const canShare = typeof navigator.share === "function";

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const created = await createShare({
        routineId: routine.id,
        creatorName: shownName.trim().slice(0, MAX_NAME) || undefined,
      });
      setCode(created.code);
    } catch (cause: unknown) {
      setError(toMessage(cause, "공유하지 못했어요"));
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, which: "code" | "link") {
    setError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
    } catch {
      setError("복사하지 못했어요. 길게 눌러 직접 복사해 주세요.");
    }
  }

  async function shareNative() {
    try {
      await navigator.share({
        title: routine.name,
        text: `${routine.name} — 유틴에서 같이 해요`,
        url,
      });
    } catch {
      // 공유창을 그냥 닫은 것: 알릴 게 없다.
    }
  }

  async function revoke() {
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      await revokeShare({ code });
      onClose();
    } catch (cause: unknown) {
      setError(toMessage(cause, "공유를 멈추지 못했어요"));
      setBusy(false);
    }
  }

  return (
    <div
      ref={dialogRef}
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={busy ? undefined : onClose}
    >
      {/* 시트 안쪽 클릭이 스크림으로 새어 닫히지 않게(앱 모달 공통 규칙) */}
      <div
        className={styles.sheet}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.bar}>
          <h2 id={titleId} className={styles.title}>
            루틴 공유
          </h2>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            disabled={busy}
            aria-label="닫기"
          >
            <Icon name="close" />
          </button>
        </div>

        {!code ? (
          <>
            <p className={styles.lead}>
              링크를 받은 사람은 로그인 없이 이 루틴을 보고 자기 루틴에 담을 수
              있어요.
            </p>
            <label htmlFor={nameId} className={styles.label}>
              보일 이름(선택)
            </label>
            <input
              ref={nameRef}
              id={nameId}
              className={styles.input}
              value={shownName}
              maxLength={MAX_NAME}
              placeholder="예: 유틴맘"
              autoComplete="nickname"
              onChange={(event) => setName(event.target.value)}
            />
            <button
              type="button"
              className={styles.primary}
              onClick={() => void create()}
              disabled={busy}
            >
              <Icon name="link" />
              {busy ? "만드는 중…" : "공유 링크 만들기"}
            </button>
            <p className={styles.hint}>
              다시 공유하면 같은 링크가 지금 내용으로 바뀌어요.
            </p>
          </>
        ) : (
          <>
            <div className={styles.codeRow}>
              <span className={styles.codeLabel}>공유 코드</span>
              <strong className={styles.code}>{formatShareCode(code)}</strong>
              <button
                type="button"
                className={styles.small}
                onClick={() => void copy(code, "code")}
              >
                {copied === "code" ? "복사했어요" : "코드 복사"}
              </button>
            </div>
            <input
              className={styles.input}
              value={url}
              readOnly
              aria-label="공유 링크"
              onFocus={(event) => event.currentTarget.select()}
            />
            <div className={styles.actions}>
              {canShare && (
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => void shareNative()}
                >
                  <Icon name="ios_share" />
                  공유하기
                </button>
              )}
              <button
                type="button"
                className={canShare ? styles.secondary : styles.primary}
                onClick={() => void copy(url, "link")}
              >
                <Icon name="content_copy" />
                {copied === "link" ? "복사했어요" : "링크 복사"}
              </button>
            </div>
            <p className={styles.hint}>
              카카오톡에 붙이면 루틴 이름이 담긴 미리보기가 떠요.
            </p>
            <button
              type="button"
              className={styles.danger}
              onClick={() => void revoke()}
              disabled={busy}
            >
              공유 멈추기
            </button>
          </>
        )}

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
