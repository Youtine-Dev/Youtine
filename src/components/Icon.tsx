import styles from "./Icon.module.css";

type Props = {
  /** Material Symbols 아이콘 이름 (예: "home", "wb_sunny") */
  name: string;
  /** 채워진(FILL 1) 아이콘으로 그린다 — 주로 활성 탭 표시용 */
  filled?: boolean;
  size?: "sm" | "md";
  className?: string;
};

/**
 * Material Symbols 아이콘.
 * 폰트는 layout.tsx에서 CDN으로 불러온다. Google 이 주는 보조 클래스(`material-symbols-outlined`)는
 * **붙이지 않는다** — 그 CSS 가 앱 CSS 보다 늦게 로드돼 `font-size: 24px` 가 `size="sm"`(16px)과
 * 화면별 크기 지정을 전부 덮었다(실측: 링크 순서 앱 CSS → Google). 같은 선언은 Icon.module.css 에 있다.
 */
export function Icon({ name, filled, size = "md", className }: Props) {
  return (
    <span
      aria-hidden="true"
      className={[
        styles.icon,
        styles[size],
        filled ? styles.filled : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {name}
    </span>
  );
}
