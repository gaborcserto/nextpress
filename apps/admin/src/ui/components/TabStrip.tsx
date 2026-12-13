"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";

import styles from "./TabStrip.module.css";

export function TabStrip<T extends string>({
  label,
  active,
  tabs,
  onSelect,
}: {
  label: string;
  active: T;
  tabs: readonly { id: T; label: string; panelId: string }[];
  onSelect: (id: T) => void;
}) {
  const [focused, setFocused] = useState<T | null>(null);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const buttons =
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
        ':scope > [role="tab"]',
      );
    const direction =
      getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    let target: number;

    switch (event.key) {
      case "ArrowLeft":
        target = (index - direction + tabs.length) % tabs.length;
        break;
      case "ArrowRight":
        target = (index + direction + tabs.length) % tabs.length;
        break;
      case "Home":
        target = 0;
        break;
      case "End":
        target = tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    buttons?.[target]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={styles.tabs}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(null);
        }
      }}
    >
      {tabs.map(({ id, label, panelId }, index) => (
        <button
          key={id}
          id={`${panelId}-tab`}
          type="button"
          role="tab"
          aria-selected={id === active}
          aria-controls={panelId}
          tabIndex={id === (focused ?? active) ? 0 : -1}
          onFocus={() => setFocused(id)}
          onClick={() => onSelect(id)}
          onKeyDown={(event) => moveFocus(event, index)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({
  id,
  active,
  className,
  children,
}: {
  id: string;
  active: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      id={id}
      role="tabpanel"
      aria-labelledby={`${id}-tab`}
      tabIndex={0}
      hidden={!active}
      className={className}
    >
      {children}
    </div>
  );
}
