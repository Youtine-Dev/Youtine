"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Icon } from "@/components/Icon";
import { NotificationBell } from "@/components/Notifications/NotificationBell";
import { load, remove, save } from "@/lib/storage/local";
import { useStored } from "@/lib/storage/useStored";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import { useModalFocus } from "@/lib/useModalFocus";

import styles from "./TopAppBar.module.css";

/** 표시 이름. 계정이 없는 앱이라 기기(localStorage)가 정본이다. 고양이 유틴이 이 이름으로 부른다. */
export const NAME_KEY = "user-name";
/**
 * 테마 선택("light"|"dark", 없으면 시스템).
 * ⚠️ layout.tsx 의 부트스트랩 스크립트가 같은 키(al:v1:theme)를 원문으로 읽는다. 키를 바꾸면 그쪽도 함께.
 */
const THEME_KEY = "theme";

type ThemeMode = "system" | "light" | "dark";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "시스템" },
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
];

/**
 * 선택을 저장하고 즉시 적용한다. "시스템"은 저장을 지우고 현재 OS 값을 반영한다.
 * 기본은 시스템을 따른다(dark-mode.md › Best practices). 시연(발표)에서 전환이 필요해 선택지는 남겼다.
 */
function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === "system") {
    remove(THEME_KEY);
    root.dataset.theme = window.matchMedia("(prefers-color-scheme: dark)")
      .matches
      ? "dark"
      : "light";
  } else {
    save(THEME_KEY, mode);
    root.dataset.theme = mode;
  }
  // 상태바 색도 따라간다. layout.tsx 부트스트랩이 만든 하나뿐인 theme-color 를 갱신한다.
  document
    .querySelector('meta[name="theme-color"]:not([media])')
    ?.setAttribute(
      "content",
      getComputedStyle(root).getPropertyValue("--surface").trim(),
    );
}

/** 설정 시트: 이름·화면 모드. 그룹 목록 모양(settings.md, lists-and-tables.md). */
function SettingsSheet({ onClose }: { onClose: () => void }) {
  useBodyScrollLock();
  const nameId = useId();
  const titleId = useId();

  // 열릴 때 한 번 읽는다. 입력은 즉시 저장되므로 별도 저장 버튼이 없다.
  const [name, setName] = useState(() => load<string>(NAME_KEY, ""));
  const theme = useStored<ThemeMode | null>(THEME_KEY, null);
  const mode: ThemeMode = theme.value ?? "system";

  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalFocus(sheetRef, closeRef);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      {/* 시트 안쪽 클릭이 스크림으로 새어 닫히지 않게 막는다 */}
      <div
        ref={sheetRef}
        className={styles.sheet}
        onClick={(event) => event.stopPropagation()}
      >
        <span className={styles.grabber} aria-hidden="true" />
        <div className={styles.sheetBar}>
          <h2 id={titleId} className={styles.sheetTitle}>
            설정
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.done}
            onClick={onClose}
          >
            완료
          </button>
        </div>

        <p className={styles.groupHeader}>
          <label htmlFor={nameId}>이름</label>
        </p>
        <div className={styles.group}>
          <input
            id={nameId}
            className={styles.input}
            value={name}
            placeholder="유틴이 부를 이름"
            onChange={(event) => {
              setName(event.target.value);
              // 입력 즉시 저장. subscribe 로 홈의 고양이 말풍선도 바로 갱신된다.
              save(NAME_KEY, event.target.value);
            }}
            maxLength={20}
            autoComplete="nickname"
          />
        </div>
        <p className={styles.groupFooter}>이 기기에만 저장돼요.</p>

        <p className={styles.groupHeader}>화면 모드</p>
        <div
          className={styles.segment}
          role="radiogroup"
          aria-label="화면 모드"
        >
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={mode === option.value}
              className={`${styles.segmentItem} ${
                mode === option.value ? styles.segmentActive : ""
              }`}
              onClick={() => applyTheme(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * 탭 화면의 내비게이션 바(iOS): 처음엔 투명한 바 + 본문 위 큰 제목, 스크롤해서 큰 제목이 바 밑으로
 * 들어가면 유리 막대에 작은 제목이 뜬다(toolbars.md, liquid-glass.md › Scroll edge effect).
 * 오른쪽 버튼 묶음(화면 전용 · 알림 · 설정)은 유리 캡슐 하나에 모은다(iOS 26 툴바 그룹).
 *
 * @param title 큰 제목이자 페이지 h1.
 * @param eyebrow 큰 제목 위 작은 글(예: 오늘 날짜). 클라이언트에서 계산할 값은 컴포넌트로 넘긴다.
 * @param actions 화면 전용 버튼(예: 상점의 주문 내역·장바구니). 44px 아이콘 버튼으로 맞출 것.
 */
export function TopAppBar({
  title,
  eyebrow,
  actions,
}: {
  title: string;
  eyebrow?: ReactNode;
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const target = titleRef.current;
    if (!target) return;
    // 큰 제목이 바(52px + 안전 영역) 밑으로 사라지면 접힌 상태. 바 높이만큼 위를 잘라 관찰한다.
    const observer = new IntersectionObserver(
      ([entry]) => setCollapsed(!entry.isIntersecting),
      { rootMargin: "-56px 0px 0px 0px", threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <header
        className={styles.bar}
        data-collapsed={collapsed ? "" : undefined}
      >
        <div className={styles.inner}>
          {/* 접혔을 때만 보이는 작은 제목. 제목은 아래 h1 이 맡으므로 스크린리더에서는 숨긴다. */}
          <span className={styles.compactTitle} aria-hidden="true">
            {title}
          </span>
          <div className={styles.actions}>
            {actions}
            <NotificationBell />
            <button
              type="button"
              className={styles.gear}
              onClick={() => setOpen(true)}
              aria-label="설정"
            >
              <Icon name="settings" />
            </button>
          </div>
        </div>
      </header>

      <div className={styles.titleBlock} data-large-title="">
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 ref={titleRef} className={styles.largeTitle}>
          {title}
        </h1>
      </div>

      {/* 포털: 바에 backdrop-filter 가 있어 fixed 자손의 기준 박스가 헤더가 된다(실측). */}
      {open &&
        createPortal(
          <SettingsSheet onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}
