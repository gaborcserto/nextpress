import { useState, type KeyboardEvent, type ReactNode } from "react";

import styles from "./TabStrip.module.css";

/** Arrow keys wrap around the strip; Home and End jump to its ends. Other keys are not navigation. */
function nextTabIndex({
  key,
  index,
  count,
  rtl,
}: {
  key: string;
  index: number;
  count: number;
  rtl: boolean;
}): number | null {
  const step = rtl ? -1 : 1;

  switch (key) {
    case "ArrowLeft":
      return (index - step + count) % count;
    case "ArrowRight":
      return (index + step + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

function stripTabs(tab: HTMLElement) {
  return tab.parentElement?.querySelectorAll<HTMLButtonElement>(
    ':scope > [role="tab"]',
  );
}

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
    const target = nextTabIndex({
      key: event.key,
      index,
      count: tabs.length,
      rtl: getComputedStyle(event.currentTarget).direction === "rtl",
    });

    if (target === null) {
      return;
    }

    event.preventDefault();
    stripTabs(event.currentTarget)?.[target]?.focus();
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
