import { FaCheck, FaFileAlt, FaTag, FaTimes, FaTrashAlt } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";

import styles from "./ListActionBar.module.css";

import type { IconType } from "react-icons";

type ListStatusCounts = {
  published: number;
  drafts: number;
  scheduled: number;
};

type ListActionBarProps = {
  total: number;
  /** Whole-collection status totals, when the list response provides them. */
  counts?: ListStatusCounts;
  itemLabel: string;
  /** Localized count text; the default names the item with one label, which does not pluralize. */
  formatCount?: (count: number) => string;
  selectedCount: number;
  onClearAction: () => void;
  onPublishAction?: () => void;
  onDraftAction?: () => void;
  onAddTagAction?: () => void;
  onDeleteAction?: () => void;
  /** Disables bulk controls while a request for the selection is in flight. */
  busy?: boolean;
};

function StatusCount({
  tone,
  label,
}: {
  tone: "published" | "draft" | "scheduled";
  label: string;
}) {
  return (
    <span className={styles.countItem}>
      <span aria-hidden="true" className={styles[tone]} />
      {label}
    </span>
  );
}

/**
 * Left side of a list's sticky action row: item counts, or the selection
 * controls once rows are selected. The create action sits beside it.
 */
export function ListActionBar(props: ListActionBarProps) {
  if (props.selectedCount === 0) {
    return <ListCounts {...props} />;
  }

  return <ListSelectionBar {...props} />;
}

function ListCounts({
  total,
  counts,
  itemLabel,
  formatCount,
}: Pick<ListActionBarProps, "total" | "counts" | "itemLabel" | "formatCount">) {
  const translate = useTranslations();

  return (
    <p className={styles.counts}>
      <strong>
        {formatCount
          ? formatCount(total)
          : translate("content.itemCount", { count: total, label: itemLabel })}
      </strong>
      {counts && (
        <>
          <StatusCount
            tone="published"
            label={translate("content.countPublished", {
              count: counts.published,
            })}
          />
          <StatusCount
            tone="draft"
            label={
              counts.drafts === 1
                ? translate("content.countDraftOne")
                : translate("content.countDrafts", { count: counts.drafts })
            }
          />
          <StatusCount
            tone="scheduled"
            label={translate("content.countScheduled", {
              count: counts.scheduled,
            })}
          />
        </>
      )}
    </p>
  );
}

type SelectionBarProps = Pick<
  ListActionBarProps,
  | "selectedCount"
  | "onClearAction"
  | "onPublishAction"
  | "onDraftAction"
  | "onAddTagAction"
  | "onDeleteAction"
  | "busy"
>;

function ListSelectionBar({
  selectedCount,
  onClearAction,
  onPublishAction,
  onDraftAction,
  onAddTagAction,
  onDeleteAction,
  busy = false,
}: SelectionBarProps) {
  const translate = useTranslations();

  return (
    <div
      className={styles.selection}
      role="group"
      aria-label={translate("content.selection")}
    >
      <p role="status" className={styles.selectedCount}>
        {translate("content.selectedCount", { count: selectedCount })}
      </p>
      <ListBulkActions
        busy={busy}
        onPublishAction={onPublishAction}
        onDraftAction={onDraftAction}
        onAddTagAction={onAddTagAction}
        onDeleteAction={onDeleteAction}
      />
      <AdminButton type="button" icon={FaTimes} onClick={onClearAction}>
        {translate("content.clearSelection")}
      </AdminButton>
    </div>
  );
}

/** The bulk commands for the selection; each appears only when its handler is provided. */
function ListBulkActions({
  busy = false,
  onPublishAction,
  onDraftAction,
  onAddTagAction,
  onDeleteAction,
}: Pick<
  ListActionBarProps,
  | "busy"
  | "onPublishAction"
  | "onDraftAction"
  | "onAddTagAction"
  | "onDeleteAction"
>) {
  const translate = useTranslations();

  return (
    <>
      {onPublishAction && (
        <BulkActionButton
          icon={FaCheck}
          busy={busy}
          onClickAction={onPublishAction}
        >
          {translate("content.bulkPublish")}
        </BulkActionButton>
      )}
      {onDraftAction && (
        <BulkActionButton
          icon={FaFileAlt}
          busy={busy}
          onClickAction={onDraftAction}
        >
          {translate("content.bulkDraft")}
        </BulkActionButton>
      )}
      {onAddTagAction && (
        <BulkActionButton
          icon={FaTag}
          busy={busy}
          onClickAction={onAddTagAction}
        >
          {translate("content.bulkAddTag")}
        </BulkActionButton>
      )}
      {onDeleteAction && (
        <BulkActionButton
          icon={FaTrashAlt}
          busy={busy}
          danger
          onClickAction={onDeleteAction}
        >
          {translate("general.actions.delete")}
        </BulkActionButton>
      )}
    </>
  );
}

/** An outlined bulk command; all of them are disabled while a selection request is in flight. */
function BulkActionButton({
  icon,
  busy,
  danger = false,
  onClickAction,
  children,
}: {
  icon: IconType;
  busy: boolean;
  danger?: boolean;
  onClickAction: () => void;
  children: string;
}) {
  return (
    <AdminButton
      type="button"
      icon={icon}
      variant="outline"
      color={danger ? "error" : undefined}
      disabled={busy}
      onClick={onClickAction}
    >
      {children}
    </AdminButton>
  );
}
