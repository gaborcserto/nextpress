import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { ConfirmDialog, Select } from "@/ui/primitives";

import type { ContentBulkCommands } from "./use-content-bulk-commands";
import type { TagOption } from "./use-taxonomy-filter-options";

/** Confirmation for bulk publish or draft of the selection. */
export function ContentBulkStatusDialog({
  bulk,
}: {
  bulk: ContentBulkCommands;
}) {
  const translate = useTranslations();
  const { number } = useFormatter();
  const { bulkStatusConfirm } = bulk;

  return (
    <ConfirmDialog
      open={bulkStatusConfirm.open}
      error={bulkStatusConfirm.error}
      title={
        bulkStatusConfirm.payload?.action === "draft"
          ? translate("content.bulkDraftTitle")
          : translate("content.bulkPublishTitle")
      }
      confirmLabel={
        bulkStatusConfirm.payload?.action === "draft"
          ? translate("content.bulkDraft")
          : translate("content.bulkPublish")
      }
      loading={bulkStatusConfirm.pending}
      onCancelAction={bulkStatusConfirm.hide}
      onConfirmAction={bulk.confirmStatus}
    >
      {bulkStatusConfirm.payload ? (
        <p>
          {translate(
            bulkStatusConfirm.payload.action === "draft"
              ? "content.bulkDraftNamed"
              : "content.bulkPublishNamed",
            { count: number(bulkStatusConfirm.payload.ids.length) },
          )}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}

/** Choose a tag, then apply it to the selection. */
export function ContentBulkTagDialog({
  bulk,
  tags,
}: {
  bulk: ContentBulkCommands;
  tags: TagOption[];
}) {
  const translate = useTranslations();
  const { number } = useFormatter();
  const { bulkTagConfirm, bulkTagId, setBulkTagId, confirmTag } = bulk.bulkTag;

  return (
    <ConfirmDialog
      open={bulkTagConfirm.open}
      error={bulkTagConfirm.error}
      title={translate("content.bulkAddTagTitle")}
      confirmLabel={translate("content.bulkAddTag")}
      loading={bulkTagConfirm.pending}
      onCancelAction={bulkTagConfirm.hide}
      onConfirmAction={confirmTag}
    >
      <Select
        label={translate("content.bulkTagLabel")}
        placeholder={translate("content.bulkTagPlaceholder")}
        value={bulkTagId}
        options={tags.map(({ id, name }) => ({ value: id, label: name }))}
        onChangeAction={setBulkTagId}
        fullWidth
      />
      {bulkTagConfirm.payload ? (
        <p>
          {translate("content.bulkTagNamed", {
            count: number(bulkTagConfirm.payload.ids.length),
          })}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
