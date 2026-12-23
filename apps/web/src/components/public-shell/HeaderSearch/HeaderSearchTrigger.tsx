import { IoSearchOutline } from "react-icons/io5";

import styles from "./HeaderSearch.module.css";

import type { RefObject } from "react";

type HeaderSearchTriggerProps = {
  triggerRef: RefObject<HTMLButtonElement | null>;
  label: string;
  open: boolean;
  controlsId: string;
  onToggle: () => void;
};

// The icon button that opens the search panel on small screens.
export function HeaderSearchTrigger({
  triggerRef,
  label,
  open,
  controlsId,
  onToggle,
}: HeaderSearchTriggerProps) {
  return (
    <button
      ref={triggerRef}
      className={styles.trigger}
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={controlsId}
      onClick={onToggle}
    >
      <IoSearchOutline aria-hidden="true" />
    </button>
  );
}
