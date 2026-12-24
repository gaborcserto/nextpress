import { type CSSProperties, type ReactNode } from "react";
import { FaChevronDown, FaGripVertical } from "react-icons/fa";
import { FaXmark } from "react-icons/fa6";

import { AdminIconButton } from "@/ui/primitives/Buttons";

import styles from "./Sortable.module.css";

import type { SortableHandleProps } from "./useSortableReorder";

type SortableDropPlaceholderProps = {
  height: number;
  /** Nesting level of the drop target; zero for flat lists. */
  depth?: number;
  /** Pixels per nesting level. */
  indent?: number;
};

export function SortableDropPlaceholder({
  height,
  depth = 0,
  indent = 0,
}: SortableDropPlaceholderProps) {
  const offset = depth * indent;

  return (
    <li
      aria-hidden="true"
      className={styles.dropPlaceholder}
      style={{
        height,
        marginInlineStart: offset,
        width: `calc(100% - ${offset}px)`,
      }}
    />
  );
}

export function SortableDragPreview({
  drag,
  label,
}: {
  drag: { x: number; y: number; width: number };
  label: string;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-50 rounded-(--radius-control) border border-(--accent-solid) bg-(--surface-elevated) px-4 py-3 text-sm shadow-lg"
      style={{
        left: Math.max(
          8,
          Math.min(drag.x + 12, window.innerWidth - drag.width - 8),
        ),
        top: drag.y + 12,
        width: drag.width,
      }}
    >
      {label}
    </div>
  );
}

type SortableRowProps = {
  id: string;
  depth?: number;
  status?: string;
  dragging?: boolean;
  className?: string;
  headerClassName?: string;
  disclosureClassName?: string;
  style?: CSSProperties;
  handleProps: SortableHandleProps;
  handleLabel: string;
  handleTitle?: string;
  handleDisabled?: boolean;
  handleDescribedBy?: string;
  /** Row content between the drag handle and the trailing actions. */
  children: ReactNode;
  /** Trailing removal action, for example `SortableRemoveButton`. */
  remove: ReactNode;
  /** Configuration revealed by expanding the row. Omit it when the row has nothing to configure. */
  expansion?: ReactNode;
};

/**
 * One reorderable row, shared by the Menus items and the homepage selections. The handle starts a
 * drag or moves the row with the arrow keys; the trailing action removes the item from its
 * collection. The row is a disclosure only when there is configuration to show.
 */
export function SortableRow({
  id,
  depth = 0,
  status,
  dragging = false,
  className,
  headerClassName,
  disclosureClassName,
  style,
  handleProps,
  handleLabel,
  handleTitle,
  handleDisabled = false,
  handleDescribedBy,
  children,
  remove,
  expansion,
}: SortableRowProps) {
  const expandable = Boolean(expansion);
  const header = (
    <>
      <SortableHandleButton
        label={handleLabel}
        describedBy={handleDescribedBy}
        title={handleTitle}
        disabled={handleDisabled}
        handleProps={handleProps}
      />
      {children}
      {expandable ? (
        <FaChevronDown aria-hidden="true" className={styles.expansionIcon} />
      ) : null}
      {remove}
    </>
  );

  return (
    <li
      data-sortable-id={id}
      data-sortable-depth={depth}
      data-status={status}
      style={style}
      className={`${styles.row} ${dragging ? "opacity-40" : ""} ${className ?? ""}`}
    >
      <SortableRowBody
        header={header}
        headerClass={`${styles.header} ${headerClassName ?? ""}`}
        disclosureClassName={disclosureClassName}
        expansion={expansion}
      />
    </li>
  );
}

// A disclosure only when the row has configuration to show; otherwise a plain header.
function SortableRowBody({
  header,
  headerClass,
  disclosureClassName,
  expansion,
}: {
  header: ReactNode;
  headerClass: string;
  disclosureClassName?: string;
  expansion?: ReactNode;
}) {
  if (!expansion) {
    return <div className={headerClass}>{header}</div>;
  }

  return (
    <details className={`group ${disclosureClassName ?? ""}`}>
      <summary
        className={`cursor-pointer list-none focus-visible:outline-2 focus-visible:outline-(--focus-color) [&::-webkit-details-marker]:hidden ${headerClass}`}
      >
        {header}
      </summary>
      {expansion}
    </details>
  );
}

/** The drag handle: pressing starts a drag, and its click never reaches the disclosure. */
export function SortableHandleButton({
  label,
  describedBy,
  title,
  disabled,
  handleProps,
}: {
  label: string;
  describedBy?: string;
  title?: string;
  disabled: boolean;
  handleProps?: SortableHandleProps;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-describedby={describedBy}
      title={title}
      disabled={disabled}
      className={styles.handle}
      {...handleProps}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <FaGripVertical aria-hidden="true" className="size-4" />
    </button>
  );
}

/** Removes an item from this collection only; the underlying page, post or category is untouched. */
export function SortableRemoveButton({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <AdminIconButton
      type="button"
      icon={FaXmark}
      iconSize={14}
      size="md"
      variant="ghost"
      aria-label={label}
      title={label}
      className={styles.remove}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onRemove();
      }}
    />
  );
}
