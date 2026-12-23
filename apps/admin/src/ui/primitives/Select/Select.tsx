import { useId } from "react";
import { FiChevronDown } from "react-icons/fi";

import { cx } from "@/ui/utils/class-names";

import { FieldFeedback, FieldLabel, fieldDescription } from "../FieldFeedback";

import type { SelectProps } from "./Select.types";

/** Join classNames like in `Input` component */
export default function Select({
  label,
  hint,
  error,
  id,
  fullWidth,
  className,
  value,
  defaultValue,
  name,
  required,
  options,
  onChangeAction,
  disabled,
  placeholder,
  "aria-describedby": externalDescription,
  "aria-invalid": invalid,
  "aria-label": accessibleLabel,
}: SelectProps) {
  const generatedId = useId();
  const selectId = id || generatedId;

  const describedBy = fieldDescription({
    id: selectId,
    hint,
    error,
    describedBy: externalDescription,
  });

  return (
    <div className="form-control">
      <FieldLabel id={selectId} label={label} required={required} />

      <div className={cx("admin-select-trigger", fullWidth && "w-full")}>
        <select
          id={selectId}
          aria-label={accessibleLabel}
          aria-invalid={error ? true : invalid}
          aria-describedby={describedBy}
          disabled={disabled}
          className={cx("select", className)}
          name={name}
          required={required}
          defaultValue={
            value === undefined
              ? (defaultValue ?? (placeholder ? "" : undefined))
              : undefined
          }
          value={value}
          onChange={(event) => onChangeAction?.(event.target.value)}
        >
          <SelectOptions placeholder={placeholder} options={options} />
        </select>
        <FiChevronDown className="admin-select-chevron" aria-hidden="true" />
      </div>

      <FieldFeedback id={selectId} hint={hint} error={error} />
    </div>
  );
}

function SelectOptions({
  placeholder,
  options,
}: Pick<SelectProps, "placeholder" | "options">) {
  return (
    <>
      {placeholder && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}

      {options.map((opt) => (
        <option key={opt.value} value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </option>
      ))}
    </>
  );
}
