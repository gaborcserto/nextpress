import { pluralCategory } from "@nextpress/shared/i18n";

import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { ConfirmDialog } from "@/ui/primitives";

import { taxonomyCopy } from "./taxonomy-copy";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";
import type { useTaxonomyDelete } from "./use-taxonomy-delete";

type DeleteProps = {
  remove: ReturnType<typeof useTaxonomyDelete>;
  isCategory: boolean;
  translate: TaxonomyTranslate;
};

// Confirms removal of the selected rows in one dialog.
function TaxonomyBulkDeleteDialog({
  remove,
  isCategory,
  translate,
}: DeleteProps) {
  return (
    <ConfirmDialog
      open={remove.bulkConfirm.open}
      error={remove.bulkConfirm.error}
      title={translate(taxonomyCopy(isCategory).remove)}
      confirmLabel={translate("general.actions.delete")}
      confirmColor="error"
      loading={remove.bulkConfirm.pending}
      onCancelAction={remove.bulkConfirm.hide}
      onConfirmAction={remove.onConfirmBulkDelete}
    >
      <p>
        {translate("content.bulkDeleteNamed", {
          count: remove.bulkConfirm.payload?.ids.length ?? 0,
        })}
      </p>
    </ConfirmDialog>
  );
}

// Confirms removal of one row; a tag in use reports how many posts or pages carry it.
function TaxonomyDeleteDialog({ remove, isCategory, translate }: DeleteProps) {
  const locale = useAdminLocale();
  const { confirm } = remove;

  return (
    <ConfirmDialog
      open={confirm.open}
      error={confirm.error}
      title={translate(taxonomyCopy(isCategory).remove)}
      confirmLabel={translate("general.actions.delete")}
      confirmColor="error"
      loading={confirm.pending}
      onCancelAction={confirm.hide}
      onConfirmAction={remove.onConfirmDelete}
    >
      {confirm.payload ? (
        <>
          <p>
            {translate("taxonomy.deleteNamed", { name: confirm.payload.name })}
          </p>
          {isCategory ? (
            <p className="mt-2">{translate("taxonomy.categoryDeleteHint")}</p>
          ) : (
            <p className="mt-2">
              {translate(
                pluralCategory(locale, confirm.payload.usedCount) === "one"
                  ? "taxonomy.deleteTagUsedOne"
                  : "taxonomy.deleteTagUsedOther",
                { count: confirm.payload.usedCount },
              )}
            </p>
          )}
        </>
      ) : null}
    </ConfirmDialog>
  );
}

// Both delete dialogs stay mounted so their open state and copy follow the hook.
export function TaxonomyDeleteDialogs(props: DeleteProps) {
  return (
    <>
      <TaxonomyBulkDeleteDialog {...props} />
      <TaxonomyDeleteDialog {...props} />
    </>
  );
}
