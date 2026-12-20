"use client";

import { useId } from "react";
import { FiCheck } from "react-icons/fi";

export type AccentSwatchOption = {
  id: string;
  label: string;
  color: string;
};

type AccentSwatchesProps = {
  label: string;
  value: string;
  options: readonly AccentSwatchOption[];
  onChangeAction: (id: string) => void;
};

/**
 * Curated accent palettes as a radio group. Native radios give arrow-key movement and the accessible
 * name; the swatch only shows the choice, so every option keeps its visible name.
 */
export function AccentSwatches({
  label,
  value,
  options,
  onChangeAction,
}: AccentSwatchesProps) {
  const groupName = useId();

  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        {options.map((option) => {
          const selected = option.id === value;

          return (
            <label
              key={option.id}
              className="admin-accent-option cursor-pointer"
            >
              <input
                type="radio"
                name={groupName}
                value={option.id}
                checked={selected}
                className="admin-accent-input"
                onChange={() => onChangeAction(option.id)}
              />
              <span
                aria-hidden="true"
                className="admin-accent-swatch"
                style={{ backgroundColor: option.color }}
              >
                {selected ? <FiCheck size={18} /> : null}
              </span>
              <span className="text-sm">{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
