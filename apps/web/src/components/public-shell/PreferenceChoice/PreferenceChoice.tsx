import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { IoCheckmarkOutline } from "react-icons/io5";

import styles from "./PreferenceChoice.module.css";

import type { IconType } from "react-icons";

type PreferenceOption = {
  value: string;
  label: string;
  lang?: string;
  icon?: IconType;
};

type PreferenceChoiceProps = {
  label: string;
  value: string;
  options: PreferenceOption[];
  icon: ReactNode;
  onChange: (value: string) => void;
};

export function PreferenceChoice({
  label,
  value,
  options,
  icon,
  onChange,
}: PreferenceChoiceProps) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useDesktopMenuDismissal({ open, container, menu, trigger, setOpen });
  const keys = useMenuKeyboard({ open, menu, trigger, setOpen });

  function selectOption(nextValue: string) {
    setOpen(false);
    trigger.current?.focus();
    onChange(nextValue);
  }

  return (
    <div className={styles.desktop} ref={container} onBlur={keys.handleBlur}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        onKeyDown={keys.handleTriggerKeyDown}
      >
        {icon}
      </button>
      {/* Keep the closed menu in SSR and hydration; CSS and inert handle its exit. */}
      <div
        ref={menu}
        id={id}
        role="menu"
        aria-label={label}
        className={styles.menu}
        data-open={open}
        aria-hidden={!open}
        inert={!open}
        onKeyDown={keys.handleMenuKeyDown}
      >
        <PreferenceMenuItems
          options={options}
          value={value}
          onSelectAction={selectOption}
        />
      </div>
    </div>
  );
}

function PreferenceMenuItems({
  options,
  value,
  onSelectAction,
}: {
  options: PreferenceOption[];
  value: string;
  onSelectAction: (value: string) => void;
}) {
  return options.map(
    ({ value: optionValue, label: optionLabel, lang, icon: Icon }) => (
      <button
        key={optionValue}
        type="button"
        className={styles.menuItem}
        role="menuitemradio"
        aria-checked={value === optionValue}
        tabIndex={-1}
        lang={lang}
        onClick={() => onSelectAction(optionValue)}
      >
        {Icon && <Icon aria-hidden="true" />}
        <span>{optionLabel}</span>
        <IoCheckmarkOutline
          className={styles.check}
          data-selected={value === optionValue}
          aria-hidden="true"
        />
      </button>
    ),
  );
}

/**
 * Keyboard handling for the trigger and the open menu: Escape closes and returns focus to the trigger;
 * arrows open the menu or move between items, Home and End jump to the ends.
 */
function useMenuKeyboard({
  open,
  menu,
  trigger,
  setOpen,
}: {
  open: boolean;
  menu: RefObject<HTMLDivElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  setOpen: (open: boolean) => void;
}) {
  function closeToTrigger(event: KeyboardEvent) {
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    trigger.current?.focus();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && open) {
      closeToTrigger(event);
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      closeToTrigger(event);

      return;
    }

    const items = Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
    );
    const index = items.findIndex((item) => item === document.activeElement);
    const next = nextMenuItemIndex(event.key, index, items.length);

    if (next !== null) {
      event.preventDefault();
      items[next]?.focus();
    }
  }

  // Focus leaving the control closes the menu; focus moving inside it keeps it open.
  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setOpen(false);
    }
  }

  return { handleTriggerKeyDown, handleMenuKeyDown, handleBlur };
}

/**
 * While the menu is open, focus moves to the checked item. A pointer outside the control or a
 * widening to the desktop breakpoint closes it; an outside pointer also returns focus to the trigger.
 */
function useDesktopMenuDismissal({
  open,
  container,
  menu,
  trigger,
  setOpen,
}: {
  open: boolean;
  container: RefObject<HTMLDivElement | null>;
  menu: RefObject<HTMLDivElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  setOpen: (open: boolean) => void;
}) {
  useEffect(() => {
    if (!open) {
      return;
    }

    menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();

    function dismiss(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      ) {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    function closeOnResize() {
      setOpen(false);
    }

    const breakpoint = window.matchMedia("(min-width: 56rem)");
    document.addEventListener("pointerdown", dismiss);
    breakpoint.addEventListener("change", closeOnResize);

    return () => {
      document.removeEventListener("pointerdown", dismiss);
      breakpoint.removeEventListener("change", closeOnResize);
    };
  }, [open, container, menu, trigger, setOpen]);
}

/** Arrow keys wrap through the items; Home and End jump to the ends. */
function nextMenuItemIndex(
  key: string,
  index: number,
  count: number,
): number | null {
  switch (key) {
    case "ArrowUp":
      return (index - 1 + count) % count;
    case "ArrowDown":
      return (index + 1) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
