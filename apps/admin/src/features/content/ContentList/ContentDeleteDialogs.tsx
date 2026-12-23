import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { ConfirmDialog } from "@/ui/primitives";

import type { ContentDelete } from "./use-content-delete";

/** Confirmation for deleting one row and for deleting the selection. */
export function ContentDeleteDialogs({
  deletion,
}: {
  deletion: ContentDelete;
}) {
  const translate = useTranslations();
  const { number } = useFormatter();
  const { confirm, bulkConfirm } = deletion;

  return (
    <>
      <ConfirmDialog
        open={confirm.open}
        error={confirm.error}
        title={translate("content.deleteTitle")}
        confirmLabel={translate("general.actions.delete")}
        confirmColor="error"
        loading={confirm.pending}
        onCancelAction={confirm.hide}
        onConfirmAction={deletion.confirmDelete}
      >
        {confirm.payload ? (
          <p>
            {translate("content.deleteNamed", { title: confirm.payload.title })}
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={bulkConfirm.open}
        error={bulkConfirm.error}
        title={translate("content.bulkDeleteTitle")}
        confirmLabel={translate("general.actions.delete")}
        confirmColor="error"
        loading={bulkConfirm.pending}
        onCancelAction={bulkConfirm.hide}
        onConfirmAction={deletion.confirmBulkDelete}
      >
        {bulkConfirm.payload ? (
          <p>
            {translate("content.bulkDeleteNamed", {
              count: number(bulkConfirm.payload.ids.length),
            })}
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
