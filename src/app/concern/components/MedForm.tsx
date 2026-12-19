"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Icon } from "@/components/Icon";
import {
  MED_LIMITS,
  MED_POSITIONS,
  RX_OTC,
  type Medication,
  type MedicationInput,
  type MedPosition,
  type MedSearchItem,
  type RxOtc,
} from "@/api/meds";
import {
  addMed,
  medErrorMessage,
  removeMed,
  saveMed,
  useMedSearch,
  useMedSearchAvailable,
} from "@/lib/meds/useMeds";

import section from "./ConcernSection.module.css";
import styles from "./MedsCard.module.css";
import pills from "./SkinTraitsCard.module.css";

/**
 * 고를 수 있는 피부 질환 — 한국표준질병·사인분류(KCD-9)·대한피부과학회 일반인 목록에서 고른 이름만.
 * ⛔ 질환 → 약 연결(추천)은 만들지 않는다(사용자 결정 2026-11-18, 식약처 정보제공 가이드라인).
 */
const CONDITIONS = [
  "아토피피부염",
  "지루피부염",
  "접촉피부염",
  "건선",
  "두드러기",
  "여드름",
  "주사(딸기코)",
  "백선(무좀·완선 등)",
  "어루러기",
  "단순포진(입술 물집)",
  "사마귀",
  "농가진",
  "모낭염",
  "한포진",
  "기미",
  "백반증",
] as const;
const CUSTOM = "직접 입력";

export const POSITION_LABEL: Record<MedPosition, string> = {
  after_cleanse: "세안 직후",
  before_moisturize: "보습 전",
  last: "마지막",
};

export const RX_LABEL: Record<RxOtc, string> = {
  rx: "전문의약품",
  otc: "일반의약품",
  unknown: "모름",
};

type Draft = {
  /** null = 선택 안 함, CUSTOM = 아래 글칸 */
  condition: string | null;
  customCondition: string;
  drugName: string;
  rxOtc: RxOtc;
  /** 검색으로 고른 경우만 — 이름을 고치면 지운다(다른 약의 성분이 남지 않게). */
  itemSeq: string | null;
  ingredients: string[];
  useAm: boolean;
  usePm: boolean;
  position: MedPosition;
  instructions: string;
  startDate: string;
  endDate: string;
};

function draftOf(med: Medication | null): Draft {
  const known =
    med?.conditionName == null ||
    CONDITIONS.some((name) => name === med.conditionName);
  return {
    condition: known ? (med?.conditionName ?? null) : CUSTOM,
    customCondition: known ? "" : (med?.conditionName ?? ""),
    drugName: med?.drugName ?? "",
    rxOtc: med?.rxOtc ?? "unknown",
    itemSeq: med?.itemSeq ?? null,
    ingredients: med?.ingredients ?? [],
    useAm: med?.useAm ?? false,
    usePm: med?.usePm ?? true,
    position: med?.position ?? "last",
    instructions: med?.instructions ?? "",
    startDate: med?.startDate ?? "",
    endDate: med?.endDate ?? "",
  };
}

/**
 * 약 등록·수정 폼. 인증키가 있으면 약 이름 칸이 곧 식약처 검색칸이다 — 결과를 고르면 품목기준코드·
 * 주성분이 붙고, 안 고르면 적은 이름 그대로 저장된다(키가 없어도 같은 칸으로 직접 입력).
 */
export function MedForm({
  med,
  onDone,
}: {
  /** null 이면 새로 등록 */
  med: Medication | null;
  onDone: () => void;
}) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>(() => draftOf(med));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const searchable = useMedSearchAvailable();
  const [query, setQuery] = useState<string | null>(null);
  const search = useMedSearch(searchable && !draft.itemSeq ? query : null);

  // 폼이 열리면(등록·수정 버튼이 사라진 자리) 첫 칸으로 포커스를 옮긴다.
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  // 타자마다 식약처를 부르지 않게 0.4초 기다린다.
  useEffect(() => {
    const text = draft.drugName.trim();
    const timer = setTimeout(
      () => setQuery(text.length >= 2 ? text : null),
      400,
    );
    return () => clearTimeout(timer);
  }, [draft.drugName]);

  const set = (patch: Partial<Draft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setError(null);
  };

  function pick(item: MedSearchItem) {
    set({
      drugName: item.itemName,
      rxOtc: item.rxOtc,
      itemSeq: item.itemSeq,
      ingredients: item.ingredients,
    });
    // 누른 결과 버튼이 목록과 함께 사라진다 — 포커스가 body 로 빠지지 않게 이름 칸으로 돌린다.
    nameRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.useAm && !draft.usePm) {
      setError("아침·저녁 중 하나는 골라 주세요.");
      return;
    }
    const input: MedicationInput = {
      conditionName:
        draft.condition === CUSTOM
          ? draft.customCondition.trim() || null
          : draft.condition,
      drugName: draft.drugName.trim(),
      rxOtc: draft.rxOtc,
      itemSeq: draft.itemSeq,
      ingredients: draft.ingredients,
      useAm: draft.useAm,
      usePm: draft.usePm,
      position: draft.position,
      instructions: draft.instructions.trim() || null,
      startDate: draft.startDate || null,
      endDate: draft.endDate || null,
      active: med?.active ?? true,
    };
    setSaving(true);
    setError(null);
    try {
      if (med) await saveMed({ ...input, id: med.id });
      else await addMed(input);
      onDone();
    } catch (err) {
      setError(medErrorMessage(err) ?? "저장하지 못했어요. 다시 눌러 주세요.");
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!med) return;
    setSaving(true);
    try {
      await removeMed(med.id);
      onDone();
    } catch {
      setError("삭제하지 못했어요. 다시 눌러 주세요.");
      setSaving(false);
    }
  }

  const results = search.data?.items ?? [];
  const searchStatus = search.loading
    ? "찾는 중…"
    : search.error
      ? (medErrorMessage(search.error) ?? "검색하지 못했어요.")
      : search.data && results.length === 0
        ? "검색 결과가 없어요. 적은 이름으로 저장돼요."
        : "";

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <fieldset className={pills.group} disabled={saving}>
        <legend className={pills.legend}>피부 질환</legend>
        <div className={pills.options}>
          {[null, ...CONDITIONS, CUSTOM].map((name) => (
            <Pill
              key={name ?? "none"}
              type="radio"
              name={`${id}-condition`}
              checked={draft.condition === name}
              onChange={() => set({ condition: name })}
              label={name ?? "선택 안 함"}
            />
          ))}
        </div>
        {draft.condition === CUSTOM && (
          <input
            className={`${section.input} ${styles.gap}`}
            value={draft.customCondition}
            onChange={(e) => set({ customCondition: e.target.value })}
            maxLength={MED_LIMITS.condition}
            aria-label="피부 질환 이름"
            required
          />
        )}
      </fieldset>

      <div className={styles.field}>
        <label htmlFor={`${id}-name`} className={pills.legend}>
          약 이름
        </label>
        <input
          ref={nameRef}
          id={`${id}-name`}
          className={section.input}
          value={draft.drugName}
          // 고른 뒤 이름을 고치면 다른 약이다 — 코드·성분을 지우고 직접 입력으로 돌아간다.
          onChange={(e) =>
            set({ drugName: e.target.value, itemSeq: null, ingredients: [] })
          }
          maxLength={MED_LIMITS.drugName}
          autoComplete="off"
          placeholder={searchable ? "이름으로 찾기" : undefined}
          disabled={saving}
          required
        />

        {draft.itemSeq ? (
          <p className={styles.picked}>
            <Icon name="verified" size="sm" />
            <span>
              {RX_LABEL[draft.rxOtc]}
              {draft.ingredients.length > 0 &&
                ` · ${draft.ingredients.join(", ")}`}
            </span>
          </p>
        ) : (
          searchable &&
          query && (
            <>
              <p className={section.hint} role="status">
                {searchStatus}
              </p>
              {results.length > 0 && (
                <ul className={styles.results} aria-label="검색 결과">
                  {results.map((item) => (
                    <li key={item.itemSeq}>
                      <button
                        type="button"
                        className={styles.result}
                        onClick={() => pick(item)}
                      >
                        <span className={styles.resultName}>
                          {item.itemName}
                        </span>
                        <span className={styles.resultMeta}>
                          {[item.company, RX_LABEL[item.rxOtc]]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )
        )}
      </div>

      {/* 검색으로 고르면 식약처 값이 들어가므로 묻지 않는다. */}
      {!draft.itemSeq && (
        <fieldset className={pills.group} disabled={saving}>
          <legend className={pills.legend}>구분</legend>
          <div className={pills.options}>
            {RX_OTC.map((value) => (
              <Pill
                key={value}
                type="radio"
                name={`${id}-rx`}
                checked={draft.rxOtc === value}
                onChange={() => set({ rxOtc: value })}
                label={RX_LABEL[value]}
              />
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className={pills.group} disabled={saving}>
        <legend className={pills.legend}>바르는 때</legend>
        <div className={pills.options}>
          <Pill
            type="checkbox"
            checked={draft.useAm}
            onChange={() => set({ useAm: !draft.useAm })}
            label="아침"
          />
          <Pill
            type="checkbox"
            checked={draft.usePm}
            onChange={() => set({ usePm: !draft.usePm })}
            label="저녁"
          />
        </div>
      </fieldset>

      <fieldset className={pills.group} disabled={saving}>
        <legend className={pills.legend}>루틴에서 넣을 자리</legend>
        <div className={pills.options}>
          {MED_POSITIONS.map((value) => (
            <Pill
              key={value}
              type="radio"
              name={`${id}-position`}
              checked={draft.position === value}
              onChange={() => set({ position: value })}
              label={POSITION_LABEL[value]}
            />
          ))}
        </div>
      </fieldset>

      <div className={styles.field}>
        <label htmlFor={`${id}-note`} className={pills.legend}>
          의사·약사 지침
        </label>
        <textarea
          id={`${id}-note`}
          className={section.input}
          rows={3}
          value={draft.instructions}
          onChange={(e) => set({ instructions: e.target.value })}
          maxLength={MED_LIMITS.instructions}
          placeholder="진료 때 들은 대로 적어 주세요"
          disabled={saving}
        />
      </div>

      <fieldset className={pills.group} disabled={saving}>
        <legend className={pills.legend}>
          기간
          <span className={pills.legendNote}>선택</span>
        </legend>
        <div className={styles.dates}>
          <label className={styles.dateLabel}>
            시작
            <input
              type="date"
              className={section.input}
              value={draft.startDate}
              max={draft.endDate || undefined}
              onChange={(e) => set({ startDate: e.target.value })}
            />
          </label>
          <label className={styles.dateLabel}>
            끝
            <input
              type="date"
              className={section.input}
              value={draft.endDate}
              min={draft.startDate || undefined}
              onChange={(e) => set({ endDate: e.target.value })}
            />
          </label>
        </div>
      </fieldset>

      {error && (
        <p className={section.error} role="alert">
          <Icon name="error" size="sm" />
          {error}
        </p>
      )}

      {confirmDelete ? (
        <div className={styles.footer} role="group" aria-label="삭제 확인">
          <p className={styles.confirmText}>이 약을 삭제할까요?</p>
          <button
            type="button"
            className={section.ghost}
            onClick={() => setConfirmDelete(false)}
            disabled={saving}
          >
            취소
          </button>
          <button
            type="button"
            className={styles.danger}
            onClick={handleDelete}
            disabled={saving}
          >
            삭제
          </button>
        </div>
      ) : (
        <div className={styles.footer}>
          {med && (
            <button
              type="button"
              className={`${section.ghost} ${styles.deleteLink}`}
              onClick={() => setConfirmDelete(true)}
              disabled={saving}
            >
              삭제
            </button>
          )}
          <button
            type="button"
            className={section.ghost}
            onClick={onDone}
            disabled={saving}
          >
            취소
          </button>
          <button type="submit" className={section.submit} disabled={saving}>
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      )}
    </form>
  );
}

/** '내 피부' 카드와 같은 알약 — 네이티브 radio/checkbox 를 시각적으로만 숨긴다. */
function Pill({
  type,
  name,
  checked,
  onChange,
  label,
}: {
  type: "radio" | "checkbox";
  name?: string;
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className={pills.option}>
      <input
        type={type}
        name={name}
        className={pills.input}
        checked={checked}
        onChange={onChange}
      />
      <span className={`${pills.pill} ${pills.typePill}`}>{label}</span>
    </label>
  );
}
