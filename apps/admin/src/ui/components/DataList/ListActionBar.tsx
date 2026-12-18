"use client";

import { FaCheck, FaFileAlt, FaTag, FaTimes, FaTrashAlt } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";

import styles from "./ListActionBar.module.css";

export type ListStatusCounts = {
  published: number;
  drafts: number;
  scheduled: number;
};

type ListActionBarProps = {
  total: number;
  /** Whole-collection status totals, when the list response provides them. */
  counts?: ListStatusCounts;
  itemLabel: string;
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
export function ListActionBar({
  total,
  counts,
  itemLabel,
  selectedCount,
  onClearAction,
  onPublishAction,
  onDraftAction,
  onAddTagAction,
  onDeleteAction,
  busy = false,
}: ListActionBarProps) {
  const translate = useTranslations();

  if (selectedCount === 0) {
    return (
      <p className={styles.counts}>
        <strong>
          {translate("content.itemCount", { count: total, label: itemLabel })}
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

  return (
    <div
      className={styles.selection}
      role="group"
      aria-label={translate("content.selection")}
    >
      <p role="status" className={styles.selectedCount}>
        {translate("content.selectedCount", { count: selectedCount })}
      </p>
      {onPublishAction && (
        <AdminButton
          type="button"
          icon={FaCheck}
          variant="outline"
          disabled={busy}
          onClick={onPublishAction}
        >
          {translate("content.bulkPublish")}
        </AdminButton>
      )}
      {onDraftAction && (
        <AdminButton
          type="button"
          icon={FaFileAlt}
          variant="outline"
          disabled={busy}
          onClick={onDraftAction}
        >
          {translate("content.bulkDraft")}
        </AdminButton>
      )}
      {onAddTagAction && (
        <AdminButton
          type="button"
          icon={FaTag}
          variant="outline"
          disabled={busy}
          onClick={onAddTagAction}
        >
          {translate("content.bulkAddTag")}
        </AdminButton>
      )}
      {onDeleteAction && (
        <AdminButton
          type="button"
          icon={FaTrashAlt}
          variant="outline"
          color="error"
          disabled={busy}
          onClick={onDeleteAction}
        >
          {translate("general.actions.delete")}
        </AdminButton>
      )}
      <AdminButton type="button" icon={FaTimes} onClick={onClearAction}>
        {translate("content.clearSelection")}
      </AdminButton>
    </div>
  );
}
