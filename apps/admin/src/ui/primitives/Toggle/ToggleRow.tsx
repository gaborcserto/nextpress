"use client";

import Toggle from "./Toggle";

import type { ReactNode } from "react";

type ToggleRowProps = {
  id: string;
  label: string;
  /** Short text under the label, such as template availability. */
  note?: string;
  checked: boolean;
  disabled?: boolean;
  className?: string;
  /** Dependent settings shown below the row, rendered only by the caller when the switch is on. */
  children?: ReactNode;
  onChangeAction: (checked: boolean) => void;
};

/** A settings switch row: its label on the left and the switch aligned to the right. */
export function ToggleRow({
  id,
  label,
  note,
  checked,
  disabled = false,
  className,
  children,
  onChangeAction,
}: ToggleRowProps) {
  return (
    <div className={`grid min-w-0 gap-3 ${className ?? ""}`}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <label
            htmlFor={id}
            className="block text-sm font-medium wrap-anywhere"
          >
            {label}
          </label>
          {note ? (
            <p className="text-[13px] text-(--text-muted)">{note}</p>
          ) : null}
        </div>
        <div className="shrink-0">
          <Toggle
            id={id}
            checked={checked}
            disabled={disabled}
            onChangeAction={onChangeAction}
          />
        </div>
      </div>
      {children}
    </div>
  );
}
