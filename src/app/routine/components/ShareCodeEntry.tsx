"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";

import { Icon } from "@/components/Icon";
import { normalizeShareCode } from "@/lib/share/code";

import styles from "./ShareCodeEntry.module.css";

/**
 * 공유 코드로 담기: 친구·인플루언서가 알려 준 코드를 치면 그 공유 화면(`/r/<코드>`)으로 간다.
 * 소문자·하이픈·헷갈리는 글자(O·I·L)는 받아 준다(`normalizeShareCode`).
 */
export function ShareCodeEntry() {
  const router = useRouter();
  const inputId = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = normalizeShareCode(value);
    if (!code) {
      setError("공유 코드 8자리를 확인해 주세요. 예: 7K3P-9QXM");
      return;
    }
    router.push(`/r/${code}` as Route);
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label htmlFor={inputId} className={styles.label}>
        공유 코드로 담기
      </label>
      <div className={styles.row}>
        <input
          id={inputId}
          className={styles.input}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          maxLength={11}
          placeholder="예: 7K3P-9QXM"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
        />
        <button type="submit" className={styles.submit}>
          <Icon name="arrow_forward" size="sm" />
          열기
        </button>
      </div>
      {error && (
        <p id={`${inputId}-error`} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
