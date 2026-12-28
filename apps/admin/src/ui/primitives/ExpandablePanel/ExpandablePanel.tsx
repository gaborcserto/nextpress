import { type ReactNode, type Ref } from "react";
import { FiChevronDown } from "react-icons/fi";

import styles from "./ExpandablePanel.module.css";

type ExpandablePanelProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Badges or counts shown in the header; they never expose stored values. */
  meta?: ReactNode;
  /** Brand or status icon shown before the title. */
  icon?: ReactNode;
  /** `surface` is a top-level panel; `nested` sits inside another panel and only separates rows. */
  variant?: "surface" | "nested";
  /** Initial state only: the panel opens expanded, and later toggles are not reset by re-renders. */
  defaultOpen?: boolean;
  detailsRef?: Ref<HTMLDetailsElement>;
  /** Reports each open or close, so a panel can load its data only when it is first opened. */
  onToggle?: (open: boolean) => void;
  className?: string;
  children: ReactNode;
};

/**
 * Native disclosure with the Admin panel treatment. The body stays mounted while collapsed, so
 * unsaved values inside it are kept; only the panel height changes when it opens or closes.
 */
export function ExpandablePanel({
  title,
  description,
  meta,
  icon,
  variant = "surface",
  defaultOpen = false,
  detailsRef,
  onToggle,
  className,
  children,
}: ExpandablePanelProps) {
  return (
    <details
      ref={detailsRef}
      onToggle={(event) => onToggle?.(event.currentTarget.open)}
      open={defaultOpen}
      className={[
        styles.panel,
        variant === "surface"
          ? `admin-surface ${styles.surface}`
          : styles.nested,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <summary className={styles.summary}>
        {icon}
        <span className={styles.heading}>
          <span className={styles.title}>{title}</span>
          {description ? (
            <span className={styles.description}>{description}</span>
          ) : null}
        </span>
        {meta ? <span className={styles.meta}>{meta}</span> : null}
        <FiChevronDown aria-hidden="true" className={styles.chevron} />
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
