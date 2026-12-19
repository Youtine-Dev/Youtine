import { Icon } from "@/components/Icon";
import { MAX_QTY } from "@/lib/store/cart";

import styles from "./QtyStepper.module.css";

/**
 * 수량 −/+ (1~MAX_QTY). 끝에 닿은 버튼은 `aria-disabled` 로만 막는다 —
 * `disabled` 는 누른 순간 포커스를 body 로 떨어뜨린다(m23 과 같은 이유).
 */
export function QtyStepper({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (qty: number) => void;
  /** 어떤 상품의 수량인지(스크린리더용) */
  label: string;
}) {
  const atMin = value <= 1;
  const atMax = value >= MAX_QTY;

  return (
    <div className={styles.stepper} role="group" aria-label={`${label} 수량`}>
      <button
        type="button"
        className={styles.button}
        aria-label="하나 빼기"
        aria-disabled={atMin}
        onClick={atMin ? undefined : () => onChange(value - 1)}
      >
        <Icon name="remove" size="sm" />
      </button>
      <output className={styles.value} aria-live="polite">
        {value}
      </output>
      <button
        type="button"
        className={styles.button}
        aria-label="하나 더"
        aria-disabled={atMax}
        onClick={atMax ? undefined : () => onChange(value + 1)}
      >
        <Icon name="add" size="sm" />
      </button>
    </div>
  );
}
