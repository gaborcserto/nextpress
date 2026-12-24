import styles from "./SegmentedControl.module.css";
import { useSegmentIndicator } from "./useSegmentIndicator";

import type { SegmentedControlProps } from "./SegmentedControl.types";

/** Exclusive choice with the sliding indicator used by Admin toolbars, editors and settings. */
export function SegmentedControl<Value extends string>({
  label,
  caption,
  value,
  options,
  disabled = false,
  onChangeAction,
}: SegmentedControlProps<Value>) {
  const segmentsRef = useSegmentIndicator(value);

  const group = (
    <div
      ref={segmentsRef}
      className={`${styles.segmented} w-fit max-w-full`}
      role="group"
      aria-label={label}
    >
      {options.map(
        ({
          value: optionValue,
          label: optionLabel,
          icon: Icon,
          disabled: optionDisabled,
        }) => (
          <button
            key={optionValue}
            type="button"
            className={styles.segment}
            aria-pressed={optionValue === value}
            disabled={disabled || optionDisabled}
            onClick={() => onChangeAction(optionValue)}
          >
            {Icon ? <Icon size={16} aria-hidden="true" /> : null}
            {optionLabel}
          </button>
        ),
      )}
    </div>
  );

  if (!caption) {
    return group;
  }

  // The caption uses the field label treatment, so the control's top edge lines up with inputs.
  return (
    <div className="form-control grid min-w-0 justify-items-start">
      <span className="label mb-1 leading-normal">
        <span className="label-text">{caption}</span>
      </span>

      {group}
    </div>
  );
}
