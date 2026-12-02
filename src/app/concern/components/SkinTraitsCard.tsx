"use client";

import { useId, useState } from "react";

import { Icon } from "@/components/Icon";
import { InfoTip } from "@/components/InfoTip/InfoTip";
import { saveSkinTraits, useSkinProfile } from "@/lib/data";
import {
  SKIN_CONCERNS,
  SKIN_TYPES,
  type SkinConcern,
  type SkinProfile,
} from "@/types/skincare";

import section from "./ConcernSection.module.css";
import styles from "./SkinTraitsCard.module.css";

type Traits = Pick<SkinProfile, "skinType" | "skinConcerns">;

const NONE: Traits = { skinType: null, skinConcerns: [] };

/**
 * '내 피부' — 피부 타입 하나 + 피부 고민 여러 개를 골라 저장한다(요청 12, 결정 Q10).
 * 루틴 생성이 저장된 값을 그대로 프롬프트에 넣는다 — 루틴을 만들 때마다 다시 고르지 않는다.
 *
 * 선택지는 네이티브 radio/checkbox 다 — 그룹 의미·화살표 키 이동·체크 상태 낭독을 브라우저가
 * 준다. 겉모양만 알약으로 그린다(입력은 시각적으로만 숨김, 포커스는 알약에 링으로 보인다).
 *
 * 로딩·오류 화면을 따로 그리지 않는다 — 같은 프로필을 읽는 `ConcernSection` 이 바로 아래에서
 * 로딩·다시 시도를 보여 준다. 둘 다 그리면 같은 실패가 두 번 뜬다.
 */
export function SkinTraitsCard() {
  const profile = useSkinProfile();
  const headingId = useId();
  const typeName = useId();

  /** `null` = 아직 손대지 않음 → 저장값을 보여 준다(늦게 온 프로필이 고르던 값을 덮지 않게). */
  const [draft, setDraft] = useState<Traits | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile.ready || profile.error) return null;

  const stored: Traits = profile.value ?? NONE;
  const current = draft ?? stored;
  const dirty =
    current.skinType !== stored.skinType ||
    current.skinConcerns.join() !== stored.skinConcerns.join();

  function change(next: Traits) {
    setDraft(next);
    setSaved(false);
    setError(null);
  }

  function toggleConcern(concern: SkinConcern) {
    const on = current.skinConcerns.includes(concern);
    change({
      ...current,
      // 목록 순서를 지킨다 — 저장값과 비교(dirty)·프롬프트 순서가 고른 순서에 흔들리지 않게.
      skinConcerns: SKIN_CONCERNS.filter((item) =>
        item === concern ? !on : current.skinConcerns.includes(item),
      ),
    });
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await saveSkinTraits(current);
      // 저장 함수가 프로필을 다시 받은 뒤라 초안을 버려도 화면이 되돌아가지 않는다.
      setDraft(null);
      setSaved(true);
    } catch {
      // 화면이 고른 값만 보내므로 400 은 나지 않는다 — 남는 건 DB·네트워크 실패다.
      setError("저장하지 못했어요. 다시 눌러 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={section.card} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId} className={section.heading}>
          내 피부
        </h2>
        <InfoTip label="내 피부 정보는 어디에 쓰이나요">
          <p>루틴을 만들 때 AI가 함께 참고해요.</p>
          <p>저장한 뒤에 만드는 루틴부터 반영돼요.</p>
        </InfoTip>
      </div>

      <fieldset className={styles.group} disabled={saving}>
        <legend className={styles.legend}>피부 타입</legend>
        <div className={styles.options}>
          {[...SKIN_TYPES, null].map((type) => {
            const checked = current.skinType === type;
            return (
              <label key={type ?? "none"} className={styles.option}>
                <input
                  type="radio"
                  name={typeName}
                  className={styles.input}
                  checked={checked}
                  onChange={() => change({ ...current, skinType: type })}
                />
                <span className={`${styles.pill} ${styles.typePill}`}>
                  {checked && <Mark />}
                  {/* null 이 "미입력"이다 — 한 번 고른 타입을 되돌릴 길이 이것뿐이다. */}
                  {type ?? "잘 모르겠어요"}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className={styles.group} disabled={saving}>
        <legend className={styles.legend}>
          피부 고민
          <span className={styles.legendNote}>여러 개 선택</span>
        </legend>
        <div className={styles.options}>
          {SKIN_CONCERNS.map((concern) => {
            const checked = current.skinConcerns.includes(concern);
            return (
              <label key={concern} className={styles.option}>
                <input
                  type="checkbox"
                  className={styles.input}
                  checked={checked}
                  onChange={() => toggleConcern(concern)}
                />
                <span className={`${styles.pill} ${styles.concernPill}`}>
                  {checked && <Mark />}
                  {concern}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {error && (
        <p className={section.error} role="alert">
          <Icon name="error" size="sm" />
          {error}
        </p>
      )}

      <div className={styles.footer}>
        <p className={styles.status} role="status">
          {saved && "저장했어요"}
        </p>
        <button
          type="button"
          className={section.submit}
          onClick={handleSave}
          disabled={!dirty || saving}
        >
          {saving ? "저장 중…" : "저장"}
        </button>
      </div>
    </section>
  );
}

/** 고른 칸의 발자국 — 앱 고양이 '유틴'과 같은 말투다. 상태 자체는 네이티브 입력이 낭독한다. */
function Mark() {
  return <Icon name="pets" filled size="sm" className={styles.mark} />;
}
