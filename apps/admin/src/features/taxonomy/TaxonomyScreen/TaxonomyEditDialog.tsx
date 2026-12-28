import { slugify } from "@nextpress/shared/slugify";

import { Alert } from "@/ui/primitives";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";

import { taxonomyCopy } from "./taxonomy-copy";
import { TaxonomyDialogActions } from "./TaxonomyDialogActions";
import { TaxonomyNameFields } from "./TaxonomyNameFields";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";
import type { useTaxonomyEdit } from "./use-taxonomy-edit";

type TaxonomyEditDialogProps = {
  edit: ReturnType<typeof useTaxonomyEdit>;
  isCategory: boolean;
  translate: TaxonomyTranslate;
};

// Renames a tag or category. The slug is editable and normalized as it is typed.
export function TaxonomyEditDialog({
  edit,
  isCategory,
  translate,
}: TaxonomyEditDialogProps) {
  return (
    <AdminFormDialog
      open={Boolean(edit.editingTag)}
      title={translate(taxonomyCopy(isCategory).edit)}
      pending={edit.saving}
      onClose={edit.close}
      className="taxonomy-dialog"
    >
      <form onSubmit={edit.saveTagEdit}>
        <fieldset disabled={edit.saving}>
          <TaxonomyNameFields
            idPrefix="edit-tag"
            name={edit.editName}
            slug={edit.editSlug}
            onNameChange={edit.setEditName}
            onSlugChange={(value) => edit.setEditSlug(slugify(value))}
            translate={translate}
          />
          <Alert status="error" message={edit.error} className="mt-3" />
          <TaxonomyDialogActions
            label={translate("general.actions.saveChanges")}
            disabled={
              !edit.dirty || !edit.editName.trim() || !edit.editSlug.trim()
            }
            loading={edit.saving}
            onCancel={edit.close}
            translate={translate}
          />
        </fieldset>
      </form>
    </AdminFormDialog>
  );
}
