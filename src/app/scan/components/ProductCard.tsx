"use client";

import Image from "next/image";
import { useState } from "react";

import type { ShelfUsage } from "@/api/shelf";
import { Icon } from "@/components/Icon";
import { LOW_RATIO } from "@/lib/capacity";
import { stepIcon } from "@/lib/stepIcon";

import card from "../../(home)/components/card.module.css";
import styles from "./ProductCard.module.css";

/**
 * 제품 카드 — **인기 제품·검색 결과·내 선반·성분별 추천이 전부 이 하나를 쓴다.**
 *
 * 예전에는 선반이 자기 CSS 로 따로 그렸는데, 같은 것을 두 벌로 그리면 반드시 갈라진다
 * (실제로 썸네일이 96px/72px 로 어긋나 있었다). 선반 쪽 모양으로 통일했다.
 *
 * ⛔ **가격을 표시하지 않는다.** 화해 실측(2026-08-18)에서 가격은 검색어에 따라 나오기도
 * 안 나오기도 했고, 나오더라도 정가가 아니라 사은품 묶음 "최저가"였다. 재현되지 않는 값을
 * 정가처럼 보여 줄 수 없다.
 *
 * ⚠️ `image` 에는 그 화면에서 **보여도 되는 이미지만** 넘긴다. 공유 카탈로그
 * (`products.image`)는 어디서나 되지만, 사용자가 직접 찍은 사진(`shelf_items.thumbnail`)은
 * 내 선반에서만 보여 준다(`db/migrations/002_product_image.sql` 참조).
 */
type Props = {
  name: string;
  /** 카테고리 칩 + 썸네일 아이콘 폴백에 쓴다. */
  category?: string;
  /** 썸네일(data URL). 없으면 카테고리 아이콘으로 폴백한다. */
  image?: string;
  /** 이름 아래 한 줄. 인기·검색은 브랜드, 선반은 성분 요약이나 주의 표시다. */
  note?: string | null;
  /** 주의 성분이 있는 제품. 테두리와 아이콘으로 표시한다. */
  flagged?: boolean;
  /** 없으면 누를 수 없는 카드다(내 선반). 있으면 버튼이 된다. */
  onSelect?: () => void;
  /** 내 선반 전용 — 남은 양 추정. 없으면(다른 목록·불러오기 실패) 게이지를 그리지 않는다. */
  level?: Level | null;
};

type Level = Pick<ShelfUsage, "ratio" | "daysLeft" | "needsRefill">;

/**
 * 게이지 옆 짧은 문구. 15% 이하면 "거의 다 썼어요", 양은 남았지만 7일 안에 떨어질 속도면
 * 남은 날을, 그 밖엔 비율을 보인다. 전부 추정이라 "약"을 붙인다.
 */
function levelLabel(level: Level): string {
  if (level.ratio <= LOW_RATIO) return "거의 다 썼어요";
  if (level.needsRefill && level.daysLeft !== null) {
    // 0일이면 "약 0일 남음"이 된다 — 모달("곧 떨어져요")과 같은 말로.
    return level.daysLeft >= 1 ? `약 ${level.daysLeft}일 남음` : "곧 떨어져요";
  }
  return `약 ${Math.round(level.ratio * 100)}% 남음`;
}

/**
 * 남은 양 병 — 선반 카드(작게)와 제품 모달(크게)이 같이 쓴다. 장식이라 스크린리더에서 숨기고,
 * 뜻은 옆 문구가 전한다. 조금이라도 남았으면 바닥에 한 줄은 보이게 한다(1% 를 빈 병으로 보이지 않게).
 */
export function RemainingBottle({
  ratio,
  alert,
  large = false,
}: {
  ratio: number;
  alert: boolean;
  large?: boolean;
}) {
  const percent = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <span
      className={`${styles.bottle} ${large ? styles.bottleLarge : ""} ${alert ? styles.bottleAlert : ""}`}
      aria-hidden="true"
    >
      <span
        className={styles.bottleFill}
        style={{ height: ratio > 0 ? `max(2px, ${percent}%)` : 0 }}
      />
    </span>
  );
}

export function ProductCard({
  name,
  category,
  image,
  note,
  flagged = false,
  onSelect,
  level,
}: Props) {
  /*
   * 로드에 실패한 src 를 기억해 아이콘으로 폴백한다(m26) — 깨진 값이면 브라우저
   * 기본 깨진 이미지 아이콘이 떴다. src 자체를 기억해야 다른 이미지로 바뀌면
   * 자동으로 다시 시도한다.
   */
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);

  const body = (
    <>
      <span className={styles.thumb}>
        {image && image !== brokenSrc ? (
          // 이미 축소된 data URL 이라 next/image 최적화가 필요 없다.
          <Image
            src={image}
            alt=""
            width={96}
            height={96}
            unoptimized
            className={styles.image}
            onError={() => setBrokenSrc(image)}
          />
        ) : (
          <Icon name={stepIcon(category ?? "")} filled />
        )}
      </span>

      {category && (
        <span className={`${card.label} ${styles.chip}`}>{category}</span>
      )}
      {/* 버튼 안이라 span 만 — 헤딩·문단은 버튼에 못 들어가고, 헤딩 탐색이 버튼 안으로 튄다(m22).
          모양은 클래스(-webkit-box)가 정해 태그와 무관하다. 섹션 제목(h2)은 바깥에 있다. */}
      <span className={styles.name}>{name}</span>
      {note && (
        <span className={`${styles.note} ${flagged ? styles.noteAlert : ""}`}>
          {/* 주의 마크는 문구 바로 왼쪽(사용자 요청 2026-11-02 — 예전엔 카드 오른쪽 위 구석) */}
          {flagged && (
            <Icon name="warning" size="sm" filled className={styles.flag} />
          )}
          {note}
        </span>
      )}
      {/* 카드 바닥에 붙인다 — 주의 문구(위)와 섞이지 않게 줄을 따로 쓴다. */}
      {level && (
        <span className={styles.levelSlot}>
          <span
            className={`${styles.level} ${level.needsRefill ? styles.levelAlert : ""}`}
          >
            <RemainingBottle ratio={level.ratio} alert={level.needsRefill} />
            {levelLabel(level)}
          </span>
        </span>
      )}
    </>
  );

  const className = `${card.card} ${styles.card} ${flagged ? styles.flagged : ""}`;

  return (
    <li>
      {/*
        누를 데가 없는 카드를 button 으로 만들면 포커스는 잡히는데 아무 일도 안 일어난다.
        선반 카드처럼 동작이 없으면 div 로 둔다.
      */}
      {onSelect ? (
        <button type="button" className={className} onClick={onSelect}>
          {body}
        </button>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  );
}
