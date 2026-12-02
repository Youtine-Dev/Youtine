"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useSWR from "swr";

import { Icon } from "@/components/Icon";
import { InfoTip } from "@/components/InfoTip/InfoTip";
import { YoutineIcon } from "@/components/YoutineIcon";
import { isProduction } from "@/lib/env";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import { useModalFocus } from "@/lib/useModalFocus";

import styles from "./NotificationBell.module.css";
import {
  fetchNotifications,
  markNotificationsRead,
  saveNotificationPrefs,
  sendTestNotification,
  type NotificationItem,
  type NotificationKind,
} from "@/api/notifications";
import {
  disablePush,
  enablePush,
  type EnablePushResult,
  pushSupported,
  registerServiceWorker,
  showSystemNotifications,
} from "./push";

/**
 * 알림함 데이터. 1분 폴링 — SWR 은 탭이 숨겨지면 폴링을 멈추고(refreshWhenHidden 기본 false),
 * 다시 보이면(visibilitychange·focus) 바로 한 번 받는다. 앱이 닫혀 있을 때는 웹 푸시가 맡는다.
 */
function useNotifications() {
  return useSWR("/notifications", fetchNotifications, {
    // 한 번도 못 받았으면 폴링하지 않는다 — 012 가 없는 DB(운영 반영 전 3000)에 1분마다 503 을 쌓지 않게.
    refreshInterval: (latest) => (latest ? 60_000 : 0),
    errorRetryCount: 3,
  });
}

const KIND_ICON: Record<NotificationKind, string> = {
  routine: "alarm",
  refill: "shopping_bag",
  info: "pets",
};

/** DB 의 link 는 서버가 만든 앱 안 경로뿐이지만, 바깥 주소(`//evil`)로 새지 않게 한 번 더 거른다. */
function inAppLink(link: string | null): Route | null {
  return link && link.startsWith("/") && !link.startsWith("//")
    ? (link as Route)
    : null;
}

const RELATIVE = new Intl.RelativeTimeFormat("ko", { numeric: "auto" });

function timeAgo(iso: string, now: number): string {
  const minutes = Math.round((Date.parse(iso) - now) / 60_000);
  if (minutes > -1) return "방금";
  if (minutes > -60) return RELATIVE.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours > -24) return RELATIVE.format(hours, "hour");
  return RELATIVE.format(Math.round(hours / 24), "day");
}

/**
 * 상단바 종 — 안 읽은 수 배지 + 알림함 시트. 서비스워커 등록과 "앱이 열려 있을 때 시스템 알림"도 여기서 한다
 * (상단바는 홈·스캔·내 고민·루틴 화면에 늘 있다).
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data } = useNotifications();
  const unread = data?.unread ?? 0;

  useEffect(() => {
    void registerServiceWorker();
  }, []);

  /*
   * 폴링으로 새로 받은 안 읽은 알림 → 시스템 알림 + 종 흔들기.
   * 첫 응답은 기준선만 잡는다 — 화면을 열 때마다 지난 알림을 다시 띄우면 안 된다.
   */
  const seenUpTo = useRef<number | null>(null);
  const [ring, setRing] = useState(0);
  useEffect(() => {
    if (!data) return;
    const top = data.items[0]?.id ?? 0;
    if (seenUpTo.current === null) {
      seenUpTo.current = top;
      return;
    }
    const since = seenUpTo.current;
    seenUpTo.current = Math.max(since, top);
    const fresh = data.items.filter((item) => item.id > since && !item.readAt);
    if (fresh.length === 0) return;
    setRing((count) => count + 1);
    void showSystemNotifications(fresh).catch(() => {});
  }, [data]);

  return (
    <>
      <button
        type="button"
        className={styles.bell}
        onClick={() => setOpen(true)}
        aria-label={unread > 0 ? `알림, 안 읽은 알림 ${unread}개` : "알림"}
      >
        {/* key 가 바뀌면 다시 마운트돼 흔들기 애니메이션이 한 번 더 돈다 */}
        {/* 클래스 없는 span 은 줄 상자(25.6px)라 버튼이 51px 로 늘었다 — 늘 grid 로 감싼다(실측) */}
        <span
          key={ring}
          className={ring > 0 ? `${styles.glyph} ${styles.ring}` : styles.glyph}
        >
          <Icon name="notifications" filled={unread > 0} />
        </span>
        {unread > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {/* 포털 — 상단바의 backdrop-filter 가 fixed 오버레이를 헤더 안에 가둔다(TopAppBar 설정 모달과 같은 이유). */}
      {open &&
        createPortal(
          <NotificationSheet onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}

function NotificationSheet({ onClose }: { onClose: () => void }) {
  useBodyScrollLock();
  const { data, error, mutate } = useNotifications();
  const [now] = useState(() => Date.now());

  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalFocus(sheetRef, closeRef);

  /*
   * 닫을 때 읽음 처리 — 열어 둔 동안은 새 알림 표시(점)가 남아 있어야 무엇이 새것인지 보인다.
   * 상한은 지금 보고 있는 목록의 최신 id(그 뒤에 온 알림까지 읽음으로 만들지 않는다).
   */
  const topId = data?.items[0]?.id;
  const hasUnread = (data?.unread ?? 0) > 0;
  const close = () => {
    if (topId && hasUnread) {
      void markNotificationsRead({ upToId: topId })
        .then(() => mutate())
        .catch(() => {});
    }
    onClose();
  };
  // 최신 close(최신 목록 기준 읽음 상한)를 부르되 리스너는 한 번만 단다.
  const onEscape = useEffectEvent(close);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEscape();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="알림"
      onClick={close}
    >
      <div
        ref={sheetRef}
        className={styles.sheet}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.sheetBar}>
          <h2 className={styles.sheetTitle}>알림</h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.close}
            onClick={close}
            aria-label="닫기"
          >
            <Icon name="close" />
          </button>
        </div>

        <PrefsRow
          enabled={data?.prefs.enabled ?? false}
          ready={data !== undefined}
          onSaved={() => void mutate()}
        />

        <div className={styles.listArea}>
          {error && !data ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>알림을 불러오지 못했어요</p>
              <button
                type="button"
                className={styles.textButton}
                onClick={() => void mutate()}
              >
                다시 불러오기
              </button>
            </div>
          ) : data && data.items.length === 0 ? (
            <div className={styles.empty}>
              <YoutineIcon size={64} />
              <p className={styles.emptyTitle}>아직 알림이 없어요</p>
              <p className={styles.emptyText}>
                루틴을 3번 이상 하면 시작 10분 전에 알려요.
              </p>
            </div>
          ) : (
            <ul className={styles.list}>
              {data?.items.map((item) => (
                <li key={item.id}>
                  <NotificationRow item={item} now={now} onOpen={close} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {!isProduction && (
          <button
            type="button"
            className={styles.textButton}
            onClick={() =>
              void sendTestNotification()
                .then(() => mutate())
                .catch(() => {})
            }
          >
            테스트 알림 보내기 (개발용)
          </button>
        )}
      </div>
    </div>
  );
}

function NotificationRow({
  item,
  now,
  onOpen,
}: {
  item: NotificationItem;
  now: number;
  onOpen: () => void;
}) {
  const href = inAppLink(item.link);
  const unread = item.readAt === null;
  const content = (
    <>
      <span
        className={`${styles.kind} ${styles[item.kind]}`}
        aria-hidden="true"
      >
        {/* 40px 원 안 — Material 목록 아바타 비율(24/40) */}
        <Icon name={KIND_ICON[item.kind]} filled />
      </span>
      <span className={styles.texts}>
        <span className={styles.itemTitle}>{item.title}</span>
        <span className={styles.itemBody}>{item.body}</span>
      </span>
      <span className={styles.meta}>
        <time dateTime={item.createdAt}>{timeAgo(item.createdAt, now)}</time>
        {unread && (
          <span className={styles.dot} role="img" aria-label="새 알림" />
        )}
      </span>
    </>
  );

  return href ? (
    <Link
      href={href}
      className={`${styles.item} ${unread ? styles.unread : ""}`}
      onClick={onOpen}
    >
      {content}
    </Link>
  ) : (
    <div className={`${styles.item} ${unread ? styles.unread : ""}`}>
      {content}
    </div>
  );
}

/** 알림 켜기/끄기. 권한 요청은 이 스위치를 누를 때만 한다(페이지 진입 시 묻지 않는다). */
function PrefsRow({
  enabled,
  ready,
  onSaved,
}: {
  enabled: boolean;
  ready: boolean;
  onSaved: () => void;
}) {
  const labelId = useId();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // 시트가 열린 뒤(클라이언트)에만 그려지므로 window 를 바로 읽어도 된다.
  const [canPush] = useState(pushSupported);
  const blocked = canPush && Notification.permission === "denied";

  const toggle = async () => {
    setBusy(true);
    setNote(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (enabled) {
        await disablePush().catch(() => {});
        await saveNotificationPrefs({ enabled: false, tz });
      } else {
        // 첫 await 가 권한 요청이어야 한다(사용자 행동 판정) — enablePush 안이 그렇다.
        const push = await enablePush().catch(
          (): EnablePushResult => "unavailable",
        );
        await saveNotificationPrefs({ enabled: true, tz });
        if (push === "denied") {
          setNote("브라우저 알림이 꺼져 있어 여기에만 모아요.");
        } else if (push === "unavailable" && canPush) {
          setNote("지금은 푸시를 못 보내 여기에만 모아요.");
        }
      }
      onSaved();
    } catch {
      setNote("저장하지 못했어요. 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.prefs}>
      <div className={styles.prefsRow}>
        <span className={styles.prefsTexts}>
          <span className={styles.prefsLabel} id={labelId}>
            알림 받기
          </span>
          {/* 켜기는 푸시 구독까지 10초 넘게 걸리기도 한다 — 그동안 스위치가 안 먹는 이유를 보인다 */}
          <span className={styles.prefsHint} aria-live="polite">
            {busy
              ? enabled
                ? "끄는 중…"
                : "켜는 중…"
              : "루틴 10분 전, 제품이 떨어질 때쯤"}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-labelledby={labelId}
          className={styles.switch}
          aria-busy={busy}
          disabled={!ready || busy}
          onClick={() => void toggle()}
        >
          <span className={styles.track}>
            <span className={styles.thumb} />
          </span>
        </button>
      </div>

      {note && (
        <p className={styles.note} role="status">
          {note}
        </p>
      )}
      {/* div — InfoTip 창(div·h2)이 이 안에 그려져 p 로는 중첩 규칙 위반이다. */}
      {!canPush && (
        <div className={`${styles.note} ${styles.noteRow}`}>
          <span>이 브라우저는 푸시를 못 받아요.</span>
          <InfoTip label="아이폰에서 푸시 받는 법">
            <p>
              Safari 공유 버튼에서 ‘홈 화면에 추가’로 설치한 앱에서 받을 수
              있어요(iOS 16.4 이상).
            </p>
          </InfoTip>
        </div>
      )}
      {blocked && enabled && (
        <p className={styles.note}>
          앱을 닫아도 받으려면 브라우저 설정에서 알림을 허용하세요.
        </p>
      )}
    </div>
  );
}
