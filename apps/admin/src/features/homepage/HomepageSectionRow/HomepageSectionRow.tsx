import { FaEye, FaEyeSlash } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { SortableRow } from "@/ui/components/Sortable";
import { Tooltip } from "@/ui/primitives";

import styles from "./HomepageSectionRow.module.css";

import type { ReactNode } from "react";

import type { SortableHandleProps } from "@/ui/components/Sortable/useSortableReorder";

export type HomepageSectionContent = {
  title: string;
  summary: string;
  note?: string;
  enabled: boolean;
  /** The switch is unavailable while the public template is unknown. */
  switchDisabled: boolean;
  onToggle: (enabled: boolean) => void;
};

export type HomepageSectionRowProps = HomepageSectionContent & {
  id: string;
  disabled: boolean;
  dragging: boolean;
  handleProps: SortableHandleProps;
  handleLabel: string;
  handleTitle: string;
  handleDisabled: boolean;
  children: ReactNode;
};

/**
 * One optional section as a compact row, built on the same sortable row as the Menus items. The
 * title and drag handle sit on the left; the summary, enabled switch and disclosure chevron on the
 * right. The settings open directly below the row and stay mounted while collapsed.
 */
export function HomepageSectionRow({
  id,
  title,
  summary,
  note,
  enabled,
  switchDisabled,
  disabled,
  dragging,
  handleProps,
  handleLabel,
  handleTitle,
  handleDisabled,
  onToggle,
  children,
}: HomepageSectionRowProps) {
  return (
    <SortableRow
      id={id}
      dragging={dragging}
      className={styles.row}
      disclosureClassName={styles.disclosure}
      headerClassName={styles.header}
      handleProps={handleProps}
      handleLabel={handleLabel}
      handleTitle={handleTitle}
      handleDisabled={handleDisabled}
      remove={null}
      expansion={<div className={styles.settings}>{children}</div>}
    >
      <span className={styles.lead}>
        <span role="heading" aria-level={3} className={styles.title}>
          {title}
        </span>
        {note ? <span className={styles.note}>{note}</span> : null}
      </span>
      <span className={styles.controls}>
        <span className={styles.summary}>{summary}</span>
        <SectionVisibility
          id={`homepage-section-visibility-${id}`}
          title={title}
          enabled={enabled}
          disabled={disabled || switchDisabled}
          onToggle={onToggle}
        />
      </span>
    </SortableRow>
  );
}

/**
 * Shows or hides a section on the public homepage. The control is the Menus visibility button:
 * an eye when the section is shown, an eye-off when it is hidden, with the same tooltip. Pointer
 * down stops propagation so pressing it never starts a drag.
 */
function SectionVisibility({
  id,
  title,
  enabled,
  disabled,
  onToggle,
}: {
  id: string;
  title: string;
  enabled: boolean;
  disabled: boolean;
  onToggle: (enabled: boolean) => void;
}) {
  const translate = useTranslations();
  const label = translate(
    enabled ? "homepage.section.hideNamed" : "homepage.section.showNamed",
    { section: title },
  );

  return (
    <Tooltip
      id={id}
      content={translate(
        enabled
          ? "homepage.section.hideTooltip"
          : "homepage.section.showTooltip",
      )}
    >
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        className="menu-visibility inline-flex size-9 shrink-0 items-center justify-center rounded-(--radius-control) border-0 bg-transparent text-(--text-muted) focus-visible:outline-2 focus-visible:outline-(--focus-color) disabled:opacity-60"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.preventDefault();
          onToggle(!enabled);
        }}
      >
        {enabled ? (
          <FaEye aria-hidden="true" />
        ) : (
          <FaEyeSlash aria-hidden="true" />
        )}
      </button>
    </Tooltip>
  );
}
