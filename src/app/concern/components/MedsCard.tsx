"use client";

import { useEffect, useId, useState } from "react";

import { Icon } from "@/components/Icon";
import { InfoTip } from "@/components/InfoTip/InfoTip";
import type { Medication } from "@/api/meds";
import { localToday } from "@/lib/meds/insert";
import { useMeds } from "@/lib/meds/useMeds";

import section from "./ConcernSection.module.css";
import { MedForm, POSITION_LABEL } from "./MedForm";
import styles from "./MedsCard.module.css";
import pills from "./SkinTraitsCard.module.css";

/** `2026-11-18` → `11/18` */
const md = (day: string) =>
  `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`;

/** 목록 한 줄의 보조 정보 — 질환·바르는 때·자리·기간. */
function metaOf(med: Medication, today: string): string {
  const times = [med.useAm && "아침", med.usePm && "저녁"]
    .filter(Boolean)
    .join("·");
  const period =
    med.endDate && med.endDate < today
      ? "기간 끝남"
      : med.startDate || med.endDate
        ? `${med.startDate ? md(med.startDate) : ""}~${med.endDate ? md(med.endDate) : ""}`
        : null;
  return [med.conditionName, times, POSITION_LABEL[med.position], period]
    .filter(Boolean)
    .join(" · ");
}

/**
 * '피부 질환·약' — 바르는 약을 등록하면 루틴 수행 중 고른 자리에 약 단계로 들어간다(요청 11, 결정 Q7).
 *
 * ⛔ 표시는 이름·성분·의사 지침만. 효능·추천·구매 링크 없음(사용자 결정 2026-11-18, 약사법 제50·61조의2·68조⑥).
 * "의사·약사 지시를 따르세요"는 안전 안내라 ⓘ 안에 숨기지 않는다.
 */
export function MedsCard() {
  const meds = useMeds();
  const baseId = useId();
  /** 열린 폼 — 'new' 는 새 등록, 그 밖엔 수정 중인 약 id */
  const [editing, setEditing] = useState<string | null>(null);
  /** 폼을 닫은 뒤 포커스를 돌려줄 버튼(사라진 자리에 포커스가 남지 않게) */
  const [returnTo, setReturnTo] = useState<string | null>(null);

  useEffect(() => {
    if (!returnTo) return;
    (
      document.getElementById(returnTo) ??
      document.getElementById(`${baseId}-new`)
    )?.focus();
  }, [returnTo, baseId]);

  const open = (target: string) => {
    setReturnTo(null);
    setEditing(target);
  };
  const close = (target: string) => () => {
    setEditing(null);
    setReturnTo(`${baseId}-${target}`);
  };

  const today = localToday();
  const headingId = `${baseId}-heading`;

  return (
    <section className={section.card} aria-labelledby={headingId}>
      <div className={pills.head}>
        <h2 id={headingId} className={section.heading}>
          피부 질환·약
        </h2>
        <InfoTip label="피부 질환·약은 어디에 쓰이나요">
          <p>등록한 약은 루틴을 할 때 고른 자리에 한 단계로 들어가요.</p>
          <p>약 단계는 루틴 기록과 달성률에 세지 않아요.</p>
          <p>약 이름 검색은 식약처 의약품 허가정보를 써요.</p>
        </InfoTip>
      </div>

      <p className={styles.notice}>
        <Icon name="medical_information" size="sm" />
        의사·약사 지시를 따르세요.
      </p>

      {!meds.ready ? null : meds.error ? (
        <p className={section.error} role="alert">
          <Icon name="error" size="sm" />약 목록을 불러오지 못했어요.
          <button type="button" className={styles.retry} onClick={meds.retry}>
            다시 시도
          </button>
        </p>
      ) : (
        <>
          {meds.value.length > 0 && (
            <ul className={styles.list}>
              {meds.value.map((med) =>
                editing === med.id ? (
                  <li key={med.id}>
                    <MedForm med={med} onDone={close(med.id)} />
                  </li>
                ) : (
                  <li key={med.id}>
                    <button
                      type="button"
                      id={`${baseId}-${med.id}`}
                      className={styles.item}
                      onClick={() => open(med.id)}
                      disabled={editing !== null}
                    >
                      <span className={styles.itemHead}>
                        <span className={styles.itemName}>{med.drugName}</span>
                        <Icon
                          name="edit"
                          size="sm"
                          className={styles.itemEdit}
                        />
                      </span>
                      <span className={styles.itemMeta}>
                        {metaOf(med, today)}
                      </span>
                      {med.ingredients.length > 0 && (
                        <span className={styles.itemMeta}>
                          {med.ingredients.join(", ")}
                        </span>
                      )}
                      {med.instructions && (
                        <span className={styles.itemNote}>
                          {med.instructions}
                        </span>
                      )}
                    </button>
                  </li>
                ),
              )}
            </ul>
          )}

          {editing === "new" ? (
            <MedForm med={null} onDone={close("new")} />
          ) : (
            <button
              type="button"
              id={`${baseId}-new`}
              className={`${section.ghost} ${styles.add}`}
              onClick={() => open("new")}
              disabled={editing !== null}
            >
              <Icon name="add" size="sm" />약 등록
            </button>
          )}
        </>
      )}
    </section>
  );
}
