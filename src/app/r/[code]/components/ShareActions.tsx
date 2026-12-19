"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { revokeShare } from "@/api/shares";
import { toMessage } from "@/app/scan/hooks/useProductRegister";
import { Icon } from "@/components/Icon";
import { importSharedRoutine } from "@/lib/data";
import { formatShareCode } from "@/lib/share/code";

import styles from "./ShareActions.module.css";

/**
 * 공유 루틴 화면의 행동: '따라 하는 루틴에 담기'(→ 담은 루틴 플레이리스트로), 이미 담았으면 열기·최신으로 다시 담기.
 * 담은 루틴은 '따라 하는 루틴' 칸에 들어간다(사용자 결정 2026-12-02: 기본 루틴·내 루틴은 그대로).
 * '내 루틴'은 직접 만든 루틴 칸 이름이라(2026-12-02) 버튼에 쓰지 않는다. 담은 루틴이 거기 있는 줄 안다.
 *
 * 공유한 사람에게는 '공유 멈추기'(2026-12-04): 원본 루틴을 지우거나 다시 만들면 공유 시트(원본 id 로 코드를
 * 받는다)로는 그 공유에 닿을 수 없다. 링크만 있으면 여기서 멈출 수 있다. 되돌릴 수 없어 한 번 더 묻는다.
 *
 * 받은 사람에게는 '링크 보내기'(2026-12-19). 받은 루틴을 새로 공유하면 만든 사람 표시가 사라져서 원본 링크를
 * 그대로 보낸다(플레이리스트의 '원본 보기'가 이 화면으로 온다). 홈 화면에 추가한 앱은 주소창이 없어 이 버튼이
 * 없으면 다시 보낼 길이 없었다.
 */
export function ShareActions({
  code,
  name,
  mine,
  savedRoutineId,
}: {
  code: string;
  name: string;
  mine: boolean;
  savedRoutineId: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [copied, setCopied] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  async function send() {
    setError(null);
    const url = `${window.location.origin}/r/${code}`;
    // 휴대폰 공유창(카카오톡 등)이 있으면 그쪽으로, 없으면 링크를 복사한다(ShareSheet 와 같은 방식).
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: name,
          text: `${name} · 유틴에서 같이 해요`,
          url,
        });
      } catch {
        // 공유창을 그냥 닫은 경우라 알릴 게 없다.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("복사하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  }

  async function stop() {
    setBusy(true);
    setError(null);
    try {
      await revokeShare({ code });
      setStopped(true);
    } catch (cause: unknown) {
      setError(toMessage(cause, "공유를 멈추지 못했어요"));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const routineId = await importSharedRoutine(code);
      router.push(`/routine/${routineId}` as Route);
    } catch (cause: unknown) {
      // 서버 사유(예: '따라 하는 루틴은 5개까지')를 그대로 보인다.
      setError(toMessage(cause, "담지 못했어요"));
      setBusy(false);
    }
  }

  if (mine && stopped) {
    return (
      <p className={styles.mine} role="status">
        <Icon name="link_off" size="sm" />
        공유를 멈췄어요. 이미 담은 사람의 루틴은 그대로예요.
      </p>
    );
  }

  if (mine) {
    return (
      <div className={styles.actions}>
        <p className={styles.mine}>
          <Icon name="ios_share" size="sm" />
          내가 공유한 루틴이에요 · 공유 코드 {formatShareCode(code)}
        </p>
        {/*
          버튼은 확인 중에도 자리를 지킨다. 바꿔 끼우면 키보드 포커스가 페이지 맨 위로 빠진다.
          확인 버튼('멈추기')을 따로 둬서 두 번 누르기로 확인을 건너뛰지 않게 한다(플레이리스트 '삭제'와 같은 모양).
        */}
        <button
          ref={triggerRef}
          type="button"
          className={styles.secondary}
          onClick={() => setConfirmStop(true)}
          disabled={busy}
        >
          <Icon name="link_off" size="sm" />
          공유 멈추기
        </button>
        {confirmStop && (
          <>
            <p className={styles.confirmText} role="alert">
              멈추면 이 링크와 코드로는 더 볼 수 없어요. 이미 담은 사람의 루틴은
              그대로예요.
            </p>
            <button
              type="button"
              className={styles.danger}
              onClick={() => void stop()}
              disabled={busy}
            >
              {busy ? "멈추는 중…" : "멈추기"}
            </button>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => {
                setConfirmStop(false);
                triggerRef.current?.focus();
              }}
              disabled={busy}
            >
              취소
            </button>
          </>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={styles.actions}>
      {savedRoutineId ? (
        <>
          <Link
            href={`/routine/${savedRoutineId}` as Route}
            className={styles.primary}
          >
            <Icon name="play_arrow" filled />
            담은 루틴 열기
          </Link>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => void save()}
            disabled={busy}
          >
            {busy ? "담는 중…" : "최신 내용으로 다시 담기"}
          </button>
        </>
      ) : (
        <button
          type="button"
          className={styles.primary}
          onClick={() => void save()}
          disabled={busy}
        >
          <Icon name="library_add" filled />
          {busy ? "담는 중…" : "따라 하는 루틴에 담기"}
        </button>
      )}
      <button
        type="button"
        className={styles.secondary}
        onClick={() => void send()}
      >
        <Icon name="ios_share" size="sm" />
        {copied ? "링크를 복사했어요" : "링크 보내기"}
      </button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
